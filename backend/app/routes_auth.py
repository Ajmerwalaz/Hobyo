from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from .auth import get_current_user, require_permission, user_permissions, user_roles
from .database import get_db
from .models import User
from .schemas import AdminUserOut, MeOut

router = APIRouter()


@router.get("/me", response_model=MeOut)
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return MeOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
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
        AdminUserOut(id=u.id, email=u.email, roles=user_roles(db, u.id))
        for u in users
    ]
