import re
import secrets

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .access import seed_access
from .config import settings
from .database import SessionLocal, get_db
from .models import Activity, Area, Category
from .routes_admin import router as admin_router
from .routes_auth import router as auth_router
from .routes_vendors import router as vendors_router
from .schemas import ActivityCreate, ActivityOut, AreaOut, CategoryOut

AREAS = [
    "Satellite", "Prahlad Nagar", "Bopal", "Vastrapur",
    "Thaltej", "Navrangpura", "SG Highway", "Gota",
]
CATEGORIES = [
    "Dance", "Music", "Sports", "Swimming", "Art & Craft",
    "Chess & Board Games", "Robotics & Coding", "Martial Arts",
    "Yoga", "Academics",
]
SAMPLE_CATEGORY = {
    "Robotics": "Robotics & Coding",
    "Chess": "Chess & Board Games",
    "Dance": "Dance",
}


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def seed():
    with SessionLocal() as db:
        # Areas and categories
        area_names = {a.name.lower() for a in db.scalars(select(Area))}
        for name in AREAS:
            if name.lower() not in area_names:
                db.add(Area(name=name))

        category_names = {c.name for c in db.scalars(select(Category))}
        for name in CATEGORIES:
            if name not in category_names:
                db.add(Category(name=name, slug=slugify(name)))
        db.commit()

        # Sample activities, only when the table is empty
        if db.scalar(select(Activity.id).limit(1)) is None:
            db.add_all([
                Activity(name="Robotics", area="Satellite", min_age=7, max_age=15, fee=2500),
                Activity(name="Chess", area="Prahlad Nagar", min_age=6, max_age=14, fee=800),
                Activity(name="Dance", area="Satellite", min_age=5, max_age=16, fee=1500),
            ])
            db.commit()

        # Link existing activities to their area and category
        area_ids = {a.name.lower(): a.id for a in db.scalars(select(Area))}
        category_ids = {c.name: c.id for c in db.scalars(select(Category))}
        for activity in db.scalars(select(Activity)):
            if activity.area_id is None:
                activity.area_id = area_ids.get(activity.area.lower())
            if activity.category_id is None and activity.name in SAMPLE_CATEGORY:
                activity.category_id = category_ids.get(SAMPLE_CATEGORY[activity.name])
        db.commit()


seed()
seed_access()

app = FastAPI(title="Hobbyo API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(admin_router)
app.include_router(vendors_router)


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


@app.get("/areas", response_model=list[AreaOut])
def list_areas(db: Session = Depends(get_db)):
    return db.scalars(select(Area).order_by(Area.name)).all()


@app.get("/categories", response_model=list[CategoryOut])
def list_categories(db: Session = Depends(get_db)):
    return db.scalars(select(Category).order_by(Category.name)).all()


@app.get("/activities", response_model=list[ActivityOut])
def list_activities(
    area: str | None = None,
    search: str | None = None,
    age: int | None = None,
    max_fee: int | None = None,
    category_id: int | None = None,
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
    if category_id is not None:
        query = query.where(Activity.category_id == category_id)

    return db.scalars(query).all()


@app.post(
    "/activities",
    response_model=ActivityOut,
    status_code=201,
    dependencies=[Depends(require_admin)],
)
def create_activity(data: ActivityCreate, db: Session = Depends(get_db)):
    activity = Activity(**data.model_dump())
    area = db.scalar(select(Area).where(func.lower(Area.name) == data.area.lower()))
    activity.area_id = area.id if area else None
    db.add(activity)
    db.commit()
    db.refresh(activity)
    return activity
