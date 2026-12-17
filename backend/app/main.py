from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .database import SessionLocal, get_db
from .models import Activity
from .schemas import ActivityCreate, ActivityOut
import secrets


from fastapi import Depends, FastAPI, Header, HTTPException

def seed():
    with SessionLocal() as db:
        if db.scalar(select(Activity.id).limit(1)) is None:
            db.add_all([
                Activity(name="Robotics", area="Satellite", min_age=7, max_age=15, fee=2500),
                Activity(name="Chess", area="Prahlad Nagar", min_age=6, max_age=14, fee=800),
                Activity(name="Dance", area="Satellite", min_age=5, max_age=16, fee=1500),
            ])
            db.commit()


seed()

app = FastAPI(title="Hobbyo API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["*"],
    allow_headers=["*"],
)

def require_admin(x_admin_key: str | None = Header(default=None)):
    expected = settings.admin_api_key
    if (
        not expected
        or not x_admin_key
        or not secrets.compare_digest(x_admin_key.encode(), expected.encode())
    ):
        raise HTTPException(status_code=403, detail="Admin key required")

@app.get("/")
def home():
    return {"message": "Hobbyo API is running"}

@app.get("/health")
def health():
    return {"status": "ok"}



@app.get("/activities", response_model=list[ActivityOut])
def list_activities(
    area: str | None = None,
    search: str | None = None,
    age: int | None = None,
    max_fee: int | None = None,
    db: Session = Depends(get_db),
):
    query = select(Activity).order_by(Activity.id)

    if area:
        query = query.where(Activity.area.ilike(f"%{area}%"))
    if search:
        query = query.where(Activity.name.ilike(f"%{search}%"))
    if age is not None:
        query = query.where(Activity.min_age <= age, Activity.max_age >= age)
    if max_fee is not None:
        query = query.where(Activity.fee <= max_fee)

    return db.scalars(query).all()


@app.post(
    "/activities",
    response_model=ActivityOut,
    status_code=201,
    dependencies=[Depends(require_admin)],
)
def create_activity(data: ActivityCreate, db: Session = Depends(get_db)):
    activity = Activity(**data.model_dump())
    db.add(activity)
    db.commit()
    db.refresh(activity)
    return activity

