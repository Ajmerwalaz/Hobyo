from datetime import datetime, timedelta, timezone

import httpx
from fastapi import HTTPException
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from .config import settings
from .enrolments import release, today
from .models import (
    Activity, AuditLog, Batch, DeletedAccount, Enrollment, Role, User, UserRole, Vendor,
)


def ensure_not_last_admin(db: Session, target: User):
    """Never let the last active super admin be disabled or deleted."""
    role = db.scalar(select(Role).where(Role.name == "super_admin"))
    if role is None or db.get(UserRole, (target.id, role.id)) is None or not target.is_active:
        return
    active_admins = db.scalar(
        select(func.count())
        .select_from(UserRole)
        .join(User, User.id == UserRole.user_id)
        .where(UserRole.role_id == role.id, User.is_active)
    )
    if active_admins <= 1:
        raise HTTPException(status_code=400, detail="You cannot remove or disable the last super admin")


def delete_login_account(user_id) -> None:
    """Remove the sign-in account at Supabase. Without this the person could just sign in again."""
    if not settings.supabase_url or not settings.supabase_secret_key:
        raise HTTPException(
            status_code=503, detail="Permanent deletion is not set up on the server yet"
        )
    try:
        response = httpx.delete(
            f"{settings.supabase_url.rstrip('/')}/auth/v1/admin/users/{user_id}",
            headers={"apikey": settings.supabase_secret_key},
            timeout=15.0,
        )
    except httpx.HTTPError:
        raise HTTPException(status_code=502, detail="Could not reach the login service. Nothing was deleted")
    # 404 means the login account is already gone, which is what we want
    if response.status_code not in (200, 204, 404):
        raise HTTPException(
            status_code=502, detail="The login service refused the request. Nothing was deleted"
        )


def remove_account(db: Session, target: User, actor: User) -> None:
    """Delete a person and everything attached to them. The caller commits."""
    ensure_not_last_admin(db, target)

    vendor = db.scalar(select(Vendor).where(Vendor.owner_id == target.id))
    if vendor is not None:
        students = db.scalar(
            select(func.count())
            .select_from(Enrollment)
            .join(Batch, Batch.id == Enrollment.batch_id)
            .join(Activity, Activity.id == Batch.activity_id)
            .where(
                Activity.vendor_id == vendor.id,
                Enrollment.status.in_(("active", "waitlisted")),
                Batch.status == "active",
                Batch.end_date >= today(),
            )
        )
        if students:
            raise HTTPException(
                status_code=409,
                detail="This vendor still has students in running or upcoming batches. Cancel those batches first",
            )

    delete_login_account(target.id)

    # Free the seats this person's children hold, so the next child on a waiting list gets in
    for place in db.scalars(
        select(Enrollment).where(
            Enrollment.parent_id == target.id, Enrollment.status.in_(("active", "waitlisted"))
        )
    ).all():
        release(db, place)

    # Old history lines mention this person's email, so blank them out
    db.execute(update(AuditLog).where(AuditLog.target == str(target.id)).values(detail="[removed]"))
    if vendor is not None:
        db.execute(
            update(AuditLog)
            .where(AuditLog.action.like("vendor.%"), AuditLog.target == str(vendor.id))
            .values(detail="[removed]")
        )

    # Remember only the id, so an old login token cannot create a new profile
    db.execute(delete(DeletedAccount).where(DeletedAccount.deleted_at < datetime.now(timezone.utc) - timedelta(days=7)))
    db.add(DeletedAccount(user_id=target.id))
    db.add(AuditLog(actor_id=actor.id, action="user.delete", target=str(target.id), detail="account deleted"))

    # Children, consents, roles, enrolments, vendor profile, activities and batches go with it
    db.delete(target)
