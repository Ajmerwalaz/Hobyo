from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from .auth import get_current_user
from .consent import CONSENT_PARAGRAPHS, CONSENT_PURPOSE, CONSENT_VERSION
from .database import get_db
from .enrolments import release
from .models import AuditLog, Child, Consent, Enrollment, User
from .schemas import ChildCreate, ChildIn, ChildOut, ConsentTextOut
from .site_settings import get_int_setting

router = APIRouter()


def check_birth_year(year: int):
    this_year = datetime.now(timezone.utc).year
    if year > this_year:
        raise HTTPException(status_code=422, detail="The birth year cannot be in the future")
    if this_year - year > 17:
        raise HTTPException(
            status_code=422, detail="This section is only for children under 18"
        )


def own_child(db: Session, user: User, child_id: int) -> Child:
    child = db.get(Child, child_id)
    # Someone else's child looks exactly like one that does not exist
    if child is None or child.parent_id != user.id:
        raise HTTPException(status_code=404, detail="Child not found")
    return child


def audit(db: Session, user: User, action: str, child_id: int):
    # The audit log never holds a child's name or birth year
    db.add(AuditLog(actor_id=user.id, action=action, target=str(child_id), detail="child profile"))


@router.get("/consent-text", response_model=ConsentTextOut)
def consent_text():
    return ConsentTextOut(version=CONSENT_VERSION, paragraphs=CONSENT_PARAGRAPHS)


@router.get("/children", response_model=list[ChildOut])
def my_children(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(Child).where(Child.parent_id == user.id).order_by(Child.id)).all()


@router.post("/children", response_model=ChildOut, status_code=201)
def add_child(
    body: ChildCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not (body.guardian_confirmed and body.consent_given):
        raise HTTPException(
            status_code=422,
            detail="Please confirm you are the child's parent or guardian and give your consent",
        )
    name = body.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Enter your child's first name")
    check_birth_year(body.birth_year)

    limit = get_int_setting(db, "max_children_per_parent")
    count = db.scalar(select(func.count()).select_from(Child).where(Child.parent_id == user.id))
    if count >= limit:
        raise HTTPException(status_code=409, detail=f"You can add up to {limit} children")

    child = Child(parent_id=user.id, name=name, birth_year=body.birth_year)
    db.add(child)
    db.flush()
    db.add(
        Consent(
            user_id=user.id,
            child_id=child.id,
            purpose=CONSENT_PURPOSE,
            policy_version=CONSENT_VERSION,
        )
    )
    audit(db, user, "child.add", child.id)
    db.commit()
    db.refresh(child)
    return child


@router.put("/children/{child_id}", response_model=ChildOut)
def edit_child(
    child_id: int,
    body: ChildIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    child = own_child(db, user, child_id)
    name = body.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Enter your child's first name")
    check_birth_year(body.birth_year)
    child.name, child.birth_year = name, body.birth_year
    audit(db, user, "child.edit", child.id)
    db.commit()
    db.refresh(child)
    return child


@router.delete("/children/{child_id}", status_code=204)
def delete_child(
    child_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    child = own_child(db, user, child_id)
    # Deleting the child withdraws the consent. The consent record stays as proof,
    # but the database detaches it from the deleted child.
    db.execute(
        update(Consent)
        .where(Consent.child_id == child.id, Consent.withdrawn_at.is_(None))
        .values(withdrawn_at=datetime.now(timezone.utc))
    )
    # Free their places first, so the next waiting child gets the seat
    open_places = db.scalars(
        select(Enrollment).where(
            Enrollment.child_id == child.id, Enrollment.status.in_(("active", "waitlisted"))
        )
    ).all()
    for place in open_places:
        release(db, place)
    audit(db, user, "child.delete", child.id)
    db.delete(child)
    db.commit()
