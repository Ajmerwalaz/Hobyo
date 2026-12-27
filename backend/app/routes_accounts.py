import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from .account_removal import ensure_not_last_admin, remove_account
from .auth import get_current_user, require_permission, user_roles
from .database import get_db
from .models import AuditLog, User
from .schemas import AdminUserOut

router = APIRouter()


def user_out(db: Session, user: User) -> AdminUserOut:
    return AdminUserOut(id=user.id, email=user.email, roles=user_roles(db, user.id), is_active=user.is_active)


def check_confirmation(target: User, confirm: str):
    expected = (target.email or str(target.id)).strip().lower()
    if confirm.strip().lower() != expected:
        raise HTTPException(status_code=400, detail="The confirmation does not match")


def get_target(db: Session, user_id) -> User:
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(status_code=404, detail="User not found")
    return target


@router.post("/admin/users/{user_id}/disable", response_model=AdminUserOut)
def disable_user(
    user_id: uuid.UUID,
    actor: User = Depends(require_permission("users.disable")),
    db: Session = Depends(get_db),
):
    target = get_target(db, user_id)
    if target.id == actor.id:
        raise HTTPException(status_code=400, detail="You cannot disable your own account")
    ensure_not_last_admin(db, target)
    if target.is_active:
        target.is_active = False
        db.add(AuditLog(actor_id=actor.id, action="user.disable", target=str(target.id), detail="account disabled"))
        db.commit()
    return user_out(db, target)


@router.post("/admin/users/{user_id}/enable", response_model=AdminUserOut)
def enable_user(
    user_id: uuid.UUID,
    actor: User = Depends(require_permission("users.disable")),
    db: Session = Depends(get_db),
):
    target = get_target(db, user_id)
    if not target.is_active:
        target.is_active = True
        db.add(AuditLog(actor_id=actor.id, action="user.enable", target=str(target.id), detail="account enabled"))
        db.commit()
    return user_out(db, target)


@router.delete("/admin/users/{user_id}", status_code=204)
def delete_user(
    user_id: uuid.UUID,
    confirm: str = Query(..., description="The person's email, typed to confirm"),
    actor: User = Depends(require_permission("users.delete")),
    db: Session = Depends(get_db),
):
    target = get_target(db, user_id)
    if target.id == actor.id:
        raise HTTPException(status_code=400, detail="To delete your own account, use the Account page")
    check_confirmation(target, confirm)
    remove_account(db, target, actor)
    db.commit()


@router.delete("/me", status_code=204)
def delete_my_account(
    confirm: str = Query(..., description="Your email, typed to confirm"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    check_confirmation(user, confirm)
    remove_account(db, user, user)
    db.commit()
