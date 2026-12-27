import uuid

import jwt
from fastapi import Depends, Header, HTTPException
from jwt import PyJWKClient
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from .models import DeletedAccount, Permission, Role, RolePermission, User, UserRole

_jwks_client: PyJWKClient | None = None


def base_url() -> str:
    return settings.supabase_url.rstrip("/")


def jwks_client() -> PyJWKClient:
    global _jwks_client
    if _jwks_client is None:
        _jwks_client = PyJWKClient(
            f"{base_url()}/auth/v1/.well-known/jwks.json", cache_keys=True
        )
    return _jwks_client


def get_claims(authorization: str | None = Header(default=None)) -> dict:
    if not settings.supabase_url:
        raise HTTPException(status_code=503, detail="Login is not set up on the server")
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Login required")

    token = authorization.split(" ", 1)[1]
    try:
        key = jwks_client().get_signing_key_from_jwt(token)
        return jwt.decode(
            token,
            key.key,
            algorithms=["ES256", "RS256"],
            audience="authenticated",
            issuer=f"{base_url()}/auth/v1",
            leeway=10,
        )
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired login")


def get_current_user(
    claims: dict = Depends(get_claims), db: Session = Depends(get_db)
) -> User:
    user_id = uuid.UUID(claims["sub"])
    user = db.get(User, user_id)

    if user is None:
        if db.get(DeletedAccount, user_id) is not None:
            raise HTTPException(status_code=401, detail="This account has been deleted")
        # First time we see this person: create their profile without a default role
        user = User(id=user_id, email=claims.get("email"))
        db.add(user)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()  # another request created it first
            user = db.get(User, user_id)

    if user is None or not user.is_active:
        raise HTTPException(status_code=403, detail="Account disabled")
    return user


def user_roles(db: Session, user_id: uuid.UUID) -> list[str]:
    query = (
        select(Role.name)
        .join(UserRole, UserRole.role_id == Role.id)
        .where(UserRole.user_id == user_id)
        .order_by(Role.name)
    )
    return list(db.scalars(query))


def user_permissions(db: Session, user_id: uuid.UUID) -> list[str]:
    query = (
        select(Permission.code)
        .distinct()
        .join(RolePermission, RolePermission.permission_id == Permission.id)
        .join(UserRole, UserRole.role_id == RolePermission.role_id)
        .where(UserRole.user_id == user_id)
        .order_by(Permission.code)
    )
    return list(db.scalars(query))


def require_permission(code: str):
    def checker(
        user: User = Depends(get_current_user), db: Session = Depends(get_db)
    ) -> User:
        if code not in user_permissions(db, user.id):
            raise HTTPException(status_code=403, detail="You do not have permission")
        return user

    return checker


def require_role(name: str, label: str):
    """Only people who hold this role. A person must have the role assigned to use these routes."""

    def checker(
        user: User = Depends(get_current_user), db: Session = Depends(get_db)
    ) -> User:
        if name not in user_roles(db, user.id):
            raise HTTPException(status_code=403, detail=f"{label} access required")
        return user

    return checker


require_customer = require_role("customer", "Parent")
