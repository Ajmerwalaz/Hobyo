from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from .auth import get_current_user
from .database import get_db
from .enrolments import (
    admission,
    batch_state,
    count_status,
    lock_batch,
    promote_waitlist,
    release,
    today,
    waitlist_position,
)
from .models import Activity, AuditLog, Batch, BatchSlot, Child, Enrollment, User, Vendor
from .routes_activities import own_activity, require_vendor
from .schemas import (
    ActivityOut,
    AdmissionIn,
    BatchIn,
    BatchOut,
    EnrollIn,
    EnrollmentOut,
    MyEnrollmentOut,
    SlotOut,
    StudentOut,
)

router = APIRouter()


# ---------------- helpers ----------------

def audit(db: Session, actor_id, action: str, target: int, detail: str):
    # Never put a child's name in here
    db.add(AuditLog(actor_id=actor_id, action=action, target=str(target), detail=detail))


def batch_outputs(db: Session, batches: list[Batch]) -> list[BatchOut]:
    if not batches:
        return []
    ids = [b.id for b in batches]

    slots: dict[int, list[BatchSlot]] = {i: [] for i in ids}
    for slot in db.scalars(
        select(BatchSlot).where(BatchSlot.batch_id.in_(ids)).order_by(BatchSlot.weekday, BatchSlot.start_time)
    ):
        slots[slot.batch_id].append(slot)

    counts = {i: {"active": 0, "waitlisted": 0} for i in ids}
    rows = db.execute(
        select(Enrollment.batch_id, Enrollment.status, func.count())
        .where(Enrollment.batch_id.in_(ids), Enrollment.status.in_(("active", "waitlisted")))
        .group_by(Enrollment.batch_id, Enrollment.status)
    )
    for batch_id, status, number in rows:
        counts[batch_id][status] = number

    result = []
    for b in batches:
        active, waiting = counts[b.id]["active"], counts[b.id]["waitlisted"]
        result.append(
            BatchOut(
                id=b.id,
                activity_id=b.activity_id,
                name=b.name,
                start_date=b.start_date,
                end_date=b.end_date,
                capacity=b.capacity,
                admission_mode=b.admission_mode,
                instructor=b.instructor,
                status=b.status,
                slots=[SlotOut.model_validate(s) for s in slots[b.id]],
                active_count=active,
                waitlist_count=waiting,
                seats_left=max(0, b.capacity - active),
                is_full=active >= b.capacity,
                state=batch_state(b),
                admission_open=admission(b)[0],
            )
        )
    return result


def replace_slots(db: Session, batch: Batch, data: BatchIn):
    db.execute(delete(BatchSlot).where(BatchSlot.batch_id == batch.id))
    for slot in data.slots:
        db.add(
            BatchSlot(
                batch_id=batch.id,
                weekday=slot.weekday,
                start_time=slot.start_time,
                end_time=slot.end_time,
            )
        )


def own_batch(db: Session, vendor: Vendor, batch_id: int) -> Batch:
    batch = db.get(Batch, batch_id)
    if batch is None:
        raise HTTPException(status_code=404, detail="Batch not found")
    activity = db.get(Activity, batch.activity_id)
    # Someone else's batch looks exactly like one that does not exist
    if activity is None or activity.vendor_id != vendor.id:
        raise HTTPException(status_code=404, detail="Batch not found")
    return batch


def visible_activity(db: Session, activity_id: int):
    """A published activity of an approved vendor (or one added by the admin)."""
    row = db.execute(
        select(Activity, Vendor.business_name)
        .outerjoin(Vendor, Vendor.id == Activity.vendor_id)
        .where(Activity.id == activity_id, Activity.status == "published")
        .where(or_(Activity.vendor_id.is_(None), Vendor.status == "approved"))
    ).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Activity not found")
    return row[0], row[1]


# ---------------- public ----------------

@router.get("/activities/{activity_id}", response_model=ActivityOut)
def activity_detail(activity_id: int, db: Session = Depends(get_db)):
    activity, vendor_name = visible_activity(db, activity_id)
    item = ActivityOut.model_validate(activity)
    item.vendor_name = vendor_name
    return item


@router.get("/activities/{activity_id}/batches", response_model=list[BatchOut])
def public_batches(activity_id: int, db: Session = Depends(get_db)):
    visible_activity(db, activity_id)
    batches = db.scalars(
        select(Batch)
        .where(Batch.activity_id == activity_id, Batch.status == "active", Batch.end_date >= today())
        .order_by(Batch.start_date, Batch.id)
    ).all()
    return batch_outputs(db, list(batches))


# ---------------- vendor ----------------

@router.get("/vendor/activities/{activity_id}/batches", response_model=list[BatchOut])
def my_batches(
    activity_id: int,
    vendor: Vendor = Depends(require_vendor),
    db: Session = Depends(get_db),
):
    own_activity(db, vendor, activity_id)
    batches = db.scalars(
        select(Batch).where(Batch.activity_id == activity_id).order_by(Batch.start_date.desc(), Batch.id.desc())
    ).all()
    return batch_outputs(db, list(batches))


@router.post("/vendor/activities/{activity_id}/batches", response_model=BatchOut, status_code=201)
def create_batch(
    activity_id: int,
    data: BatchIn,
    vendor: Vendor = Depends(require_vendor),
    db: Session = Depends(get_db),
):
    own_activity(db, vendor, activity_id)
    batch = Batch(
        activity_id=activity_id,
        name=data.name.strip(),
        start_date=data.start_date,
        end_date=data.end_date,
        capacity=data.capacity,
        admission_mode=data.admission_mode,
        instructor=data.instructor,
    )
    db.add(batch)
    db.flush()
    replace_slots(db, batch, data)
    audit(db, vendor.owner_id, "batch.create", batch.id, f"{batch.name} created")
    db.commit()
    db.refresh(batch)
    return batch_outputs(db, [batch])[0]


@router.put("/vendor/batches/{batch_id}", response_model=BatchOut)
def update_batch(
    batch_id: int,
    data: BatchIn,
    vendor: Vendor = Depends(require_vendor),
    db: Session = Depends(get_db),
):
    own_batch(db, vendor, batch_id)
    batch = lock_batch(db, batch_id)
    if batch.status == "cancelled":
        raise HTTPException(status_code=409, detail="A cancelled batch cannot be edited")

    active = count_status(db, batch.id, "active")
    if data.capacity < active:
        raise HTTPException(
            status_code=409,
            detail=f"{active} students already have a place. Remove some before lowering the capacity",
        )

    batch.name = data.name.strip()
    batch.start_date, batch.end_date = data.start_date, data.end_date
    batch.capacity, batch.admission_mode = data.capacity, data.admission_mode
    batch.instructor = data.instructor
    replace_slots(db, batch, data)
    db.flush()
    promote_waitlist(db, batch)  # a bigger capacity lets waiting students in
    audit(db, vendor.owner_id, "batch.update", batch.id, f"{batch.name} edited")
    db.commit()
    db.refresh(batch)
    return batch_outputs(db, [batch])[0]


@router.post("/vendor/batches/{batch_id}/admission", response_model=BatchOut)
def set_admission(
    batch_id: int,
    body: AdmissionIn,
    vendor: Vendor = Depends(require_vendor),
    db: Session = Depends(get_db),
):
    own_batch(db, vendor, batch_id)
    batch = lock_batch(db, batch_id)
    if batch.status == "cancelled":
        raise HTTPException(status_code=409, detail="A cancelled batch cannot be changed")
    batch.admission_mode = body.mode
    audit(db, vendor.owner_id, "batch.admission", batch.id, f"Admissions set to {body.mode}")
    db.commit()
    db.refresh(batch)
    return batch_outputs(db, [batch])[0]


@router.post("/vendor/batches/{batch_id}/cancel", response_model=BatchOut)
def cancel_batch(
    batch_id: int,
    vendor: Vendor = Depends(require_vendor),
    db: Session = Depends(get_db),
):
    own_batch(db, vendor, batch_id)
    batch = lock_batch(db, batch_id)
    if batch.status == "cancelled":
        return batch_outputs(db, [batch])[0]
    batch.status = "cancelled"
    for enrollment in db.scalars(
        select(Enrollment).where(
            Enrollment.batch_id == batch.id, Enrollment.status.in_(("active", "waitlisted"))
        )
    ):
        enrollment.status = "cancelled"
        enrollment.cancelled_at = datetime.now(timezone.utc)
    audit(db, vendor.owner_id, "batch.cancel", batch.id, f"{batch.name} cancelled")
    db.commit()
    db.refresh(batch)
    return batch_outputs(db, [batch])[0]


@router.delete("/vendor/batches/{batch_id}", status_code=204)
def delete_batch(
    batch_id: int,
    vendor: Vendor = Depends(require_vendor),
    db: Session = Depends(get_db),
):
    batch = own_batch(db, vendor, batch_id)
    used = db.scalar(select(func.count()).select_from(Enrollment).where(Enrollment.batch_id == batch.id))
    if used:
        raise HTTPException(status_code=409, detail="This batch has students. Cancel it instead")
    audit(db, vendor.owner_id, "batch.delete", batch.id, f"{batch.name} deleted")
    db.delete(batch)
    db.commit()


@router.get("/vendor/batches/{batch_id}/students", response_model=list[StudentOut])
def batch_students(
    batch_id: int,
    vendor: Vendor = Depends(require_vendor),
    db: Session = Depends(get_db),
):
    own_batch(db, vendor, batch_id)
    year = datetime.now(timezone.utc).year
    rows = db.execute(
        select(Enrollment, Child)
        .join(Child, Child.id == Enrollment.child_id)
        .where(Enrollment.batch_id == batch_id, Enrollment.status.in_(("active", "waitlisted")))
        .order_by(Enrollment.status, Enrollment.id)
    )
    # A vendor sees only a first name and an approximate age, as the parent agreed
    return [
        StudentOut(
            enrollment_id=e.id,
            child_name=c.name,
            approx_age=year - c.birth_year,
            status=e.status,
            joined_at=e.created_at,
        )
        for e, c in rows
    ]


@router.post("/vendor/enrollments/{enrollment_id}/remove", status_code=204)
def remove_student(
    enrollment_id: int,
    vendor: Vendor = Depends(require_vendor),
    db: Session = Depends(get_db),
):
    enrollment = db.get(Enrollment, enrollment_id)
    if enrollment is None:
        raise HTTPException(status_code=404, detail="Enrolment not found")
    own_batch(db, vendor, enrollment.batch_id)
    release(db, enrollment)
    audit(db, vendor.owner_id, "enrollment.remove", enrollment.id, "Removed by the vendor")
    db.commit()


# ---------------- parents ----------------

def age_fits(child: Child, activity: Activity) -> bool:
    """Only a birth year is stored, so the child is one of two ages. Allow either."""
    older = datetime.now(timezone.utc).year - child.birth_year
    younger = older - 1
    return older >= activity.min_age and younger <= activity.max_age


@router.post("/batches/{batch_id}/enroll", response_model=EnrollmentOut, status_code=201)
def enroll(
    batch_id: int,
    body: EnrollIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    child = db.get(Child, body.child_id)
    if child is None or child.parent_id != user.id:
        raise HTTPException(status_code=404, detail="Child not found")

    batch = lock_batch(db, batch_id)  # held until the end of this request
    if batch is None:
        raise HTTPException(status_code=404, detail="Batch not found")
    activity, _ = visible_activity(db, batch.activity_id)

    open_now, reason = admission(batch)
    if not open_now:
        raise HTTPException(status_code=409, detail=reason)
    if not age_fits(child, activity):
        raise HTTPException(
            status_code=422,
            detail=f"This activity is for ages {activity.min_age} to {activity.max_age}",
        )

    already = db.scalar(
        select(Enrollment.id).where(
            Enrollment.batch_id == batch.id,
            Enrollment.child_id == child.id,
            Enrollment.status.in_(("active", "waitlisted")),
        )
    )
    if already is not None:
        raise HTTPException(status_code=409, detail="Your child already has a place in this batch")

    has_seat = count_status(db, batch.id, "active") < batch.capacity
    enrollment = Enrollment(
        batch_id=batch.id,
        child_id=child.id,
        parent_id=user.id,
        status="active" if has_seat else "waitlisted",
    )
    db.add(enrollment)
    db.flush()
    audit(db, user.id, "enrollment.join", enrollment.id, enrollment.status)
    position = waitlist_position(db, enrollment)
    db.commit()
    db.refresh(enrollment)
    return EnrollmentOut(
        id=enrollment.id,
        batch_id=enrollment.batch_id,
        child_id=enrollment.child_id,
        status=enrollment.status,
        waitlist_position=position,
        created_at=enrollment.created_at,
    )


@router.get("/my/enrollments", response_model=list[MyEnrollmentOut])
def my_enrollments(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.execute(
        select(Enrollment, Batch, Activity, Child, Vendor.business_name)
        .join(Batch, Batch.id == Enrollment.batch_id)
        .join(Activity, Activity.id == Batch.activity_id)
        .join(Child, Child.id == Enrollment.child_id)
        .outerjoin(Vendor, Vendor.id == Activity.vendor_id)
        .where(Enrollment.parent_id == user.id, Enrollment.status.in_(("active", "waitlisted")))
        .order_by(Batch.start_date, Enrollment.id)
    ).all()
    return [
        MyEnrollmentOut(
            id=e.id,
            status=e.status,
            waitlist_position=waitlist_position(db, e),
            child_name=child.name,
            batch_id=b.id,
            batch_name=b.name,
            start_date=b.start_date,
            end_date=b.end_date,
            activity_id=a.id,
            activity_name=a.name,
            vendor_name=vendor_name,
        )
        for e, b, a, child, vendor_name in rows
    ]


@router.post("/my/enrollments/{enrollment_id}/cancel", status_code=204)
def cancel_my_enrollment(
    enrollment_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    enrollment = db.get(Enrollment, enrollment_id)
    if enrollment is None or enrollment.parent_id != user.id:
        raise HTTPException(status_code=404, detail="Enrolment not found")
    release(db, enrollment)
    audit(db, user.id, "enrollment.cancel", enrollment.id, "Cancelled by the parent")
    db.commit()
