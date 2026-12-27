import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .auth import require_permission, user_roles
from .database import get_db
from .models import AuditLog, Role, User, UserRole
from .schemas import AdminUserOut, RoleChange, RoleOut

router = APIRouter(prefix="/admin")


def admin_user(db: Session, user: User) -> AdminUserOut:
    return AdminUserOut(
        id=user.id, email=user.email, roles=user_roles(db, user.id), is_active=user.is_active
    )


def find_user_and_role(db: Session, user_id: uuid.UUID, role_name: str):
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    role = db.scalar(select(Role).where(Role.name == role_name))
    if role is None:
        raise HTTPException(status_code=404, detail="Unknown role")
    return user, role


@router.get(
    "/roles",
    response_model=list[RoleOut],
    dependencies=[Depends(require_permission("users.view"))],
)
def list_roles(db: Session = Depends(get_db)):
    return db.scalars(select(Role).order_by(Role.name)).all()


@router.post("/users/{user_id}/roles", response_model=AdminUserOut)
def grant_role(
    user_id: uuid.UUID,
    body: RoleChange,
    actor: User = Depends(require_permission("roles.assign")),
    db: Session = Depends(get_db),
):
    user, role = find_user_and_role(db, user_id, body.role)

    if db.get(UserRole, (user.id, role.id)) is None:
        db.add(UserRole(user_id=user.id, role_id=role.id, granted_by=actor.id))
        db.add(
            AuditLog(
                actor_id=actor.id,
                action="role.grant",
                target=str(user.id),
                detail=f"{role.name} granted to {user.email}",
            )
        )
        db.commit()

    return admin_user(db, user)


@router.delete("/users/{user_id}/roles/{role_name}", response_model=AdminUserOut)
def revoke_role(
    user_id: uuid.UUID,
    role_name: str,
    actor: User = Depends(require_permission("roles.assign")),
    db: Session = Depends(get_db),
):
    user, role = find_user_and_role(db, user_id, role_name)

    link = db.get(UserRole, (user.id, role.id))
    if link is not None:
        # Never allow the last super admin to be removed, or nobody could manage access
        if role.name == "super_admin":
            holders = db.scalar(
                select(func.count()).select_from(UserRole).where(UserRole.role_id == role.id)
            )
            if holders <= 1:
                raise HTTPException(
                    status_code=400, detail="You cannot remove the last super admin"
                )

        db.delete(link)
        db.add(
            AuditLog(
                actor_id=actor.id,
                action="role.revoke",
                target=str(user.id),
                detail=f"{role.name} removed from {user.email}",
            )
        )
        db.commit()

    return admin_user(db, user)
