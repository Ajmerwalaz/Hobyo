from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .auth import get_current_user, require_permission, user_roles
from .database import get_db
from .models import Activity, Area, AuditLog, Category, User, Vendor
from .schemas import AdminActivityOut, ReasonIn, VendorActivityIn, VendorActivityOut
from .site_settings import get_int_setting

router = APIRouter()

# If any of these change on a live activity, it goes back for review.
CONTENT_FIELDS = ("name", "description", "category_id")


def audit(db: Session, actor_id, action: str, activity: Activity, detail: str):
    db.add(AuditLog(actor_id=actor_id, action=action, target=str(activity.id), detail=detail))


def require_vendor(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> Vendor:
    """Only an approved vendor may use the vendor screens."""
    if "vendor" not in user_roles(db, user.id):
        raise HTTPException(status_code=403, detail="Vendor access required")
    vendor = db.scalar(select(Vendor).where(Vendor.owner_id == user.id))
    if vendor is None or vendor.status != "approved":
        raise HTTPException(status_code=403, detail="Your vendor account is not approved")
    return vendor


def own_activity(db: Session, vendor: Vendor, activity_id: int) -> Activity:
    activity = db.get(Activity, activity_id)
    # Someone else's activity looks exactly like one that does not exist
    if activity is None or activity.vendor_id != vendor.id:
        raise HTTPException(status_code=404, detail="Activity not found")
    return activity


def check_links(db: Session, data: VendorActivityIn) -> Area:
    area = db.get(Area, data.area_id)
    if area is None:
        raise HTTPException(status_code=404, detail="Unknown area")
    if db.get(Category, data.category_id) is None:
        raise HTTPException(status_code=404, detail="Unknown category")
    return area


# ---------------- Vendor screens ----------------

@router.get("/vendor/activities", response_model=list[VendorActivityOut])
def my_activities(vendor: Vendor = Depends(require_vendor), db: Session = Depends(get_db)):
    query = select(Activity).where(Activity.vendor_id == vendor.id).order_by(Activity.id)
    return db.scalars(query).all()


@router.post("/vendor/activities", response_model=VendorActivityOut, status_code=201)
def create_my_activity(
    data: VendorActivityIn,
    vendor: Vendor = Depends(require_vendor),
    db: Session = Depends(get_db),
):
    area = check_links(db, data)

    limit = get_int_setting(db, "vendor_max_activities")
    count = db.scalar(
        select(func.count())
        .select_from(Activity)
        .where(Activity.vendor_id == vendor.id, Activity.status != "rejected")
    )
    if count >= limit:
        raise HTTPException(
            status_code=409, detail=f"You have reached the limit of {limit} activities"
        )

    values = data.model_dump()
    activity = Activity(**values, area=area.name, vendor_id=vendor.id, status="pending")
    db.add(activity)
    db.flush()
    audit(db, vendor.owner_id, "activity.create", activity, f"{activity.name} submitted")
    db.commit()
    db.refresh(activity)
    return activity


@router.put("/vendor/activities/{activity_id}", response_model=VendorActivityOut)
def update_my_activity(
    activity_id: int,
    data: VendorActivityIn,
    vendor: Vendor = Depends(require_vendor),
    db: Session = Depends(get_db),
):
    activity = own_activity(db, vendor, activity_id)
    area = check_links(db, data)

    content_changed = any(
        getattr(activity, field) != getattr(data, field) for field in CONTENT_FIELDS
    )

    for field, value in data.model_dump().items():
        setattr(activity, field, value)
    activity.area = area.name

    note = "edited"
    if activity.status == "rejected":
        activity.status, activity.rejection_reason = "pending", None
        note = "edited and sent for review again"
    elif activity.status in ("published", "paused") and content_changed:
        activity.status = "pending"
        note = "changed and sent for review again"

    audit(db, vendor.owner_id, "activity.update", activity, f"{activity.name} {note}")
    db.commit()
    db.refresh(activity)
    return activity


@router.post("/vendor/activities/{activity_id}/pause", response_model=VendorActivityOut)
def pause_my_activity(
    activity_id: int,
    vendor: Vendor = Depends(require_vendor),
    db: Session = Depends(get_db),
):
    activity = own_activity(db, vendor, activity_id)
    if activity.status != "published":
        raise HTTPException(status_code=400, detail="Only live activities can be paused")
    activity.status = "paused"
    audit(db, vendor.owner_id, "activity.pause", activity, f"{activity.name} paused")
    db.commit()
    db.refresh(activity)
    return activity


@router.post("/vendor/activities/{activity_id}/resume", response_model=VendorActivityOut)
def resume_my_activity(
    activity_id: int,
    vendor: Vendor = Depends(require_vendor),
    db: Session = Depends(get_db),
):
    activity = own_activity(db, vendor, activity_id)
    if activity.status != "paused":
        raise HTTPException(status_code=400, detail="Only paused activities can be resumed")
    activity.status = "published"
    audit(db, vendor.owner_id, "activity.resume", activity, f"{activity.name} resumed")
    db.commit()
    db.refresh(activity)
    return activity


@router.delete("/vendor/activities/{activity_id}", status_code=204)
def delete_my_activity(
    activity_id: int,
    vendor: Vendor = Depends(require_vendor),
    db: Session = Depends(get_db),
):
    activity = own_activity(db, vendor, activity_id)
    if activity.status == "published":
        raise HTTPException(status_code=400, detail="Pause the activity before deleting it")
    audit(db, vendor.owner_id, "activity.delete", activity, f"{activity.name} deleted")
    db.delete(activity)
    db.commit()


# ---------------- Admin review ----------------

def admin_item(activity: Activity, vendor_name: str | None) -> AdminActivityOut:
    item = AdminActivityOut.model_validate(activity)
    item.vendor_name = vendor_name
    return item


@router.get("/admin/activities", response_model=list[AdminActivityOut])
def admin_list_activities(
    status: str | None = None,
    actor: User = Depends(require_permission("activities.manage")),
    db: Session = Depends(get_db),
):
    query = (
        select(Activity, Vendor.business_name)
        .outerjoin(Vendor, Vendor.id == Activity.vendor_id)
        .order_by(Activity.created_at)
    )
    if status:
        query = query.where(Activity.status == status)
    return [admin_item(a, name) for a, name in db.execute(query)]


def review_target(db: Session, activity_id: int) -> tuple[Activity, str | None]:
    row = db.execute(
        select(Activity, Vendor.business_name)
        .outerjoin(Vendor, Vendor.id == Activity.vendor_id)
        .where(Activity.id == activity_id)
    ).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Activity not found")
    return row[0], row[1]


@router.post("/admin/activities/{activity_id}/approve", response_model=AdminActivityOut)
def approve_activity(
    activity_id: int,
    actor: User = Depends(require_permission("activities.manage")),
    db: Session = Depends(get_db),
):
    activity, vendor_name = review_target(db, activity_id)
    if activity.status != "pending":
        raise HTTPException(status_code=400, detail="Only activities waiting for review can be approved")
    activity.status, activity.rejection_reason = "published", None
    audit(db, actor.id, "activity.approve", activity, f"{activity.name} approved")
    db.commit()
    db.refresh(activity)
    return admin_item(activity, vendor_name)


@router.post("/admin/activities/{activity_id}/reject", response_model=AdminActivityOut)
def reject_activity(
    activity_id: int,
    body: ReasonIn,
    actor: User = Depends(require_permission("activities.manage")),
    db: Session = Depends(get_db),
):
    activity, vendor_name = review_target(db, activity_id)
    if activity.status not in ("pending", "published", "paused"):
        raise HTTPException(status_code=400, detail="This activity is already rejected")
    activity.status, activity.rejection_reason = "rejected", body.reason
    audit(db, actor.id, "activity.reject", activity, f"{activity.name}: {body.reason}")
    db.commit()
    db.refresh(activity)
    return admin_item(activity, vendor_name)
