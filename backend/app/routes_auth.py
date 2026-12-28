from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
import uuid
from sqlalchemy import select
from sqlalchemy.orm import Session

from .auth import get_current_user, require_permission, user_permissions, user_roles
from .database import get_db
from .models import Role, User, UserRole
from .schemas import AdminUserOut, MeOut

router = APIRouter()


class ProfileUpdateIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    phone: str | None = Field(default=None, max_length=20)


class RoleSelectIn(BaseModel):
    role: str = Field(pattern="^(customer|vendor)$")
    full_name: str | None = Field(default=None, max_length=150)
    phone: str | None = Field(default=None, max_length=20)


@router.post("/auth/role", status_code=200)
def choose_role(
    body: RoleSelectIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Check if user already has roles assigned
    existing_roles = user_roles(db, user.id)
    if existing_roles:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Role already assigned",
        )
    
    if body.full_name:
        user.full_name = body.full_name.strip()
    if body.phone:
        user.phone = body.phone.strip()
    
    role_obj = db.scalar(select(Role).where(Role.name == body.role))
    if role_obj is None:
        raise HTTPException(status_code=404, detail="Role not found")
    
    db.add(UserRole(user_id=user.id, role_id=role_obj.id))
    db.commit()
    return {"status": "ok", "role": body.role}


@router.put("/profile", response_model=MeOut)
def update_profile(
    body: ProfileUpdateIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user.full_name = body.full_name.strip()
    if body.phone is not None:
        user.phone = body.phone.strip() if body.phone else None
    db.commit()
    return MeOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        roles=user_roles(db, user.id),
        permissions=user_permissions(db, user.id),
    )


@router.get("/me", response_model=MeOut)
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return MeOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        phone=user.phone,
        roles=user_roles(db, user.id),
        permissions=user_permissions(db, user.id),
    )


@router.get(
    "/admin/users",
    response_model=list[AdminUserOut],
    dependencies=[Depends(require_permission("users.view"))],
)
def admin_users(db: Session = Depends(get_db)):
    users = db.scalars(select(User).order_by(User.created_at)).all()
    return [
        AdminUserOut(
            id=u.id, email=u.email, roles=user_roles(db, u.id), is_active=u.is_active
        )
        for u in users
    ]
