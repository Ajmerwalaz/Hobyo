"""The rules for batches, seats and the waiting list. Every route uses these."""
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import Batch, Enrollment

IST = timezone(timedelta(hours=5, minutes=30))  # India has no daylight saving


def today() -> date:
    return datetime.now(IST).date()


def batch_state(batch: Batch) -> str:
    if batch.status == "cancelled":
        return "cancelled"
    now = today()
    if now > batch.end_date:
        return "completed"
    if now < batch.start_date:
        return "upcoming"
    return "running"


def admission(batch: Batch) -> tuple[bool, str]:
    """Can new students join right now? Returns (yes or no, the reason when no)."""
    state = batch_state(batch)
    if state == "cancelled":
        return False, "This batch has been cancelled"
    if state == "completed":
        return False, "This batch has finished"
    if batch.admission_mode == "paused":
        return False, "The vendor is not taking new students right now"
    if batch.admission_mode == "until_start" and today() > batch.start_date:
        return False, "This batch has started. Join the next batch when it opens"
    return True, ""


def count_status(db: Session, batch_id: int, status: str) -> int:
    return db.scalar(
        select(func.count())
        .select_from(Enrollment)
        .where(Enrollment.batch_id == batch_id, Enrollment.status == status)
    )


def lock_batch(db: Session, batch_id: int) -> Batch | None:
    """Lock the batch row so two people cannot take the last seat at the same moment."""
    return db.scalar(select(Batch).where(Batch.id == batch_id).with_for_update())


def promote_waitlist(db: Session, batch: Batch) -> int:
    """Give free seats to the people waiting, first come first served."""
    promoted = 0
    while count_status(db, batch.id, "active") < batch.capacity:
        waiting = db.scalar(
            select(Enrollment)
            .where(Enrollment.batch_id == batch.id, Enrollment.status == "waitlisted")
            .order_by(Enrollment.id)
            .limit(1)
        )
        if waiting is None:
            break
        waiting.status = "active"
        db.flush()
        promoted += 1
    return promoted


def release(db: Session, enrollment: Enrollment) -> None:
    """Cancel one place (active or waiting) and let the next person in."""
    batch = lock_batch(db, enrollment.batch_id)
    db.refresh(enrollment)
    if enrollment.status == "cancelled":
        return
    enrollment.status = "cancelled"
    enrollment.cancelled_at = datetime.now(timezone.utc)
    db.flush()
    if batch is not None and batch.status == "active":
        promote_waitlist(db, batch)


def waitlist_position(db: Session, enrollment: Enrollment) -> int | None:
    if enrollment.status != "waitlisted":
        return None
    return db.scalar(
        select(func.count())
        .select_from(Enrollment)
        .where(
            Enrollment.batch_id == enrollment.batch_id,
            Enrollment.status == "waitlisted",
            Enrollment.id <= enrollment.id,
        )
    )
