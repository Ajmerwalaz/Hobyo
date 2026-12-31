from fastapi import APIRouter, Depends, HTTPException, UploadFile, File

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .auth import get_current_user, require_permission, require_role, user_roles
from .database import get_db
from .models import SiteEvent, User, Notification
from .schemas import EventCreate, EventOut, ReasonIn

router = APIRouter()


@router.get("/events", response_model=list[EventOut])
def list_approved_events(db: Session = Depends(get_db)):
    return db.scalars(
        select(SiteEvent).where(SiteEvent.status == "approved").order_by(SiteEvent.created_at.desc())
    ).all()


@router.post("/events", response_model=EventOut, status_code=201)
def submit_event(
    body: EventCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    roles = user_roles(db, user.id)
    is_admin = "super_admin" in roles or "admin" in roles
    event_status = "approved" if is_admin else "pending"

    event = SiteEvent(
        title=body.title.strip(),
        poster_url=body.poster_url,
        join_link=body.join_link,
        description=body.description.strip(),
        submitter_id=user.id,
        status=event_status,
    )
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


@router.post("/events/upload-poster", response_model=dict)
def upload_event_poster(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Save uploaded image locally or return data URL / static path
    import os
    import uuid
    from fastapi import UploadFile, File
    
    upload_folder = os.path.join("backend", "static", "uploads")
    os.makedirs(upload_folder, exist_ok=True)
    
    ext = os.path.splitext(file.filename or "")[1] or ".jpg"
    filename = f"{uuid.uuid4()}{ext}"
    filepath = os.path.join(upload_folder, filename)
    
    with open(filepath, "wb") as buffer:
        buffer.write(file.file.read())
        
    url_path = f"/static/uploads/{filename}"
    return {"url": url_path}


@router.get(
    "/admin/events",
    response_model=list[EventOut],
    dependencies=[Depends(require_permission("activities.manage"))],
)
def admin_list_events(db: Session = Depends(get_db)):
    return db.scalars(select(SiteEvent).order_by(SiteEvent.created_at.desc())).all()


@router.post(
    "/admin/events/{event_id}/approve",
    response_model=EventOut,
    dependencies=[Depends(require_permission("activities.manage"))],
)
def approve_event(event_id: int, db: Session = Depends(get_db)):
    event = db.get(SiteEvent, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")
    event.status = "approved"
    db.commit()
    db.refresh(event)
    return event


@router.post(
    "/admin/events/{event_id}/reject",
    response_model=EventOut,
    dependencies=[Depends(require_permission("activities.manage"))],
)
def reject_event(event_id: int, body: ReasonIn, db: Session = Depends(get_db)):
    event = db.get(SiteEvent, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")
    event.status = "rejected"
    event.rejection_reason = body.reason
    
    if event.submitter_id:
        db.add(
            Notification(
                user_id=event.submitter_id,
                title="Event Submission Rejected",
                message=f"Your event '{event.title}' was not approved. Reason: {body.reason}",
            )
        )
        
    db.commit()
    db.refresh(event)
    return event


@router.put(
    "/admin/events/{event_id}",
    response_model=EventOut,
    dependencies=[Depends(require_permission("activities.manage"))],
)
def update_event_admin(event_id: int, body: EventCreate, db: Session = Depends(get_db)):
    event = db.get(SiteEvent, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")
    event.title = body.title.strip()
    if body.poster_url:
        event.poster_url = body.poster_url
    event.join_link = body.join_link
    event.description = body.description.strip()
    db.commit()
    db.refresh(event)
    return event

@router.delete(
    "/admin/events/{event_id}",
    status_code=204,
    dependencies=[Depends(require_permission("activities.manage"))],
)
def delete_event(event_id: int, db: Session = Depends(get_db)):
    event = db.get(SiteEvent, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")
    db.delete(event)
    db.commit()


@router.post("/events/{event_id}/click", status_code=204)
def track_event_click(event_id: int, db: Session = Depends(get_db)):
    event = db.get(SiteEvent, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")
    event.click_count = (event.click_count or 0) + 1
    db.commit()
    return None