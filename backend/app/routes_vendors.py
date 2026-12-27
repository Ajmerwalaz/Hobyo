import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .auth import get_current_user, require_permission
from .database import get_db
from .models import Area, AuditLog, Role, User, UserRole, Vendor
from .schemas import ReasonIn, VendorAdminOut, VendorApply, VendorOut

router = APIRouter()


def audit(db: Session, actor_id: uuid.UUID, action: str, vendor: Vendor, detail: str):
    db.add(AuditLog(actor_id=actor_id, action=action, target=str(vendor.id), detail=detail))


def set_role(db: Session, user_id: uuid.UUID, role_name: str, grant: bool, actor_id: uuid.UUID):
    role = db.scalar(select(Role).where(Role.name == role_name))
    if role is None:
        return
    link = db.get(UserRole, (user_id, role.id))
    if grant and link is None:
        db.add(UserRole(user_id=user_id, role_id=role.id, granted_by=actor_id))
    if not grant and link is not None:
        db.delete(link)


def set_vendor_role(db: Session, user_id: uuid.UUID, grant: bool, actor_id: uuid.UUID):
    """Approving makes someone a vendor and takes the parent role away, so the two stay
    separate. Suspending reverses it. An admin can still give someone both roles by hand."""
    set_role(db, user_id, "vendor", grant, actor_id)
    set_role(db, user_id, "customer", not grant, actor_id)


def get_vendor_or_404(db: Session, vendor_id: int) -> Vendor:
    vendor = db.get(Vendor, vendor_id)
    if vendor is None:
        raise HTTPException(status_code=404, detail="Vendor not found")
    return vendor


# ---- For the person applying ----

@router.post("/vendors/apply", response_model=VendorOut, status_code=201)
def apply_as_vendor(
    data: VendorApply,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if db.scalar(select(Vendor.id).where(Vendor.owner_id == user.id)) is not None:
        raise HTTPException(status_code=409, detail="You have already applied")
    if data.area_id is not None and db.get(Area, data.area_id) is None:
        raise HTTPException(status_code=404, detail="Unknown area")

    # The vendor role is NOT granted here. It comes only when an admin approves.
    vendor = Vendor(owner_id=user.id, status="pending", **data.model_dump())
    db.add(vendor)
    db.flush()
    audit(db, user.id, "vendor.apply", vendor, f"{vendor.business_name} applied")
    db.commit()
    db.refresh(vendor)
    return vendor


@router.get("/vendors/me", response_model=VendorOut)
def my_vendor(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    vendor = db.scalar(select(Vendor).where(Vendor.owner_id == user.id))
    if vendor is None:
        raise HTTPException(status_code=404, detail="No vendor application")
    return vendor


# ---- For admins ----

@router.get(
    "/admin/vendors",
    response_model=list[VendorAdminOut],
    dependencies=[Depends(require_permission("vendors.approve"))],
)
def admin_list_vendors(status: str | None = None, db: Session = Depends(get_db)):
    query = (
        select(Vendor, User.email)
        .join(User, User.id == Vendor.owner_id)
        .order_by(Vendor.created_at)
    )
    if status:
        query = query.where(Vendor.status == status)

    result = []
    for vendor, email in db.execute(query):
        item = VendorAdminOut.model_validate(vendor)
        item.owner_email = email
        result.append(item)
    return result


@router.post("/admin/vendors/{vendor_id}/approve", response_model=VendorOut)
def approve_vendor(
    vendor_id: int,
    actor: User = Depends(require_permission("vendors.approve")),
    db: Session = Depends(get_db),
):
    vendor = get_vendor_or_404(db, vendor_id)
    if vendor.status == "approved":
        return vendor
    vendor.status = "approved"
    vendor.rejection_reason = None
    vendor.reviewed_by = actor.id
    vendor.reviewed_at = datetime.now(timezone.utc)
    set_vendor_role(db, vendor.owner_id, True, actor.id)
    audit(db, actor.id, "vendor.approve", vendor, f"{vendor.business_name} approved")
    db.commit()
    db.refresh(vendor)
    return vendor


@router.post("/admin/vendors/{vendor_id}/reject", response_model=VendorOut)
def reject_vendor(
    vendor_id: int,
    body: ReasonIn,
    actor: User = Depends(require_permission("vendors.approve")),
    db: Session = Depends(get_db),
):
    vendor = get_vendor_or_404(db, vendor_id)
    if vendor.status != "pending":
        raise HTTPException(
            status_code=400, detail="Only pending applications can be rejected"
        )
    vendor.status = "rejected"
    vendor.rejection_reason = body.reason
    vendor.reviewed_by = actor.id
    vendor.reviewed_at = datetime.now(timezone.utc)
    audit(db, actor.id, "vendor.reject", vendor, f"{vendor.business_name}: {body.reason}")
    db.commit()
    db.refresh(vendor)
    return vendor


@router.post("/admin/vendors/{vendor_id}/suspend", response_model=VendorOut)
def suspend_vendor(
    vendor_id: int,
    body: ReasonIn,
    actor: User = Depends(require_permission("vendors.approve")),
    db: Session = Depends(get_db),
):
    vendor = get_vendor_or_404(db, vendor_id)
    if vendor.status != "approved":
        raise HTTPException(
            status_code=400, detail="Only approved vendors can be suspended"
        )
    vendor.status = "suspended"
    vendor.rejection_reason = body.reason
    vendor.reviewed_by = actor.id
    vendor.reviewed_at = datetime.now(timezone.utc)
    set_vendor_role(db, vendor.owner_id, False, actor.id)
    audit(db, actor.id, "vendor.suspend", vendor, f"{vendor.business_name}: {body.reason}")
    db.commit()
    db.refresh(vendor)
    return vendor
