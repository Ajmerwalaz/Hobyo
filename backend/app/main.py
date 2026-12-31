from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .access import seed_access
from .auth import require_permission
from .config import settings
from .database import SessionLocal, get_db
from .models import Activity, Area, Category, Vendor
from .routes_accounts import router as accounts_router
from .routes_activities import router as activities_router
from .routes_admin import router as admin_router
from .routes_batches import router as batches_router
from .routes_catalogue import router as catalogue_router
from .routes_children import router as children_router
from .routes_auth import router as auth_router
from .routes_settings import router as settings_router
from .routes_vendors import router as vendors_router
from .routes_events import router as events_router
from .site_settings import seed_settings
from .utils import slugify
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


def seed():
    with SessionLocal() as db:
        # Starting areas and categories, only on the very first run.
        # After that they are managed from the admin screen.
        if db.scalar(select(Area.id).limit(1)) is None:
            for name in AREAS:
                db.add(Area(name=name))
        if db.scalar(select(Category.id).limit(1)) is None:
            for name in CATEGORIES:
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
seed_settings()

app = FastAPI(title="Hobbyo API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["*"],
    allow_headers=["*"],
)

from fastapi.staticfiles import StaticFiles
import os

os.makedirs(os.path.join("backend", "static", "uploads"), exist_ok=True)
app.mount("/static", StaticFiles(directory=os.path.join("backend", "static")), name="static")

app.include_router(auth_router)
app.include_router(accounts_router)
app.include_router(admin_router)
app.include_router(vendors_router)
app.include_router(activities_router)
app.include_router(catalogue_router)
app.include_router(children_router)
app.include_router(batches_router)
app.include_router(settings_router)
app.include_router(events_router)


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
    # Visitors only see published activities, and never those of a suspended vendor
    query = (
        select(Activity, Vendor.business_name)
        .outerjoin(Vendor, Vendor.id == Activity.vendor_id)
        .where(Activity.status == "published")
        .where(or_(Activity.vendor_id.is_(None), Vendor.status == "approved"))
        .order_by(Activity.id)
    )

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

    result = []
    for activity, vendor_name in db.execute(query):
        item = ActivityOut.model_validate(activity)
        item.vendor_name = vendor_name
        result.append(item)
    return result


@app.post(
    "/activities",
    response_model=ActivityOut,
    status_code=201,
    dependencies=[Depends(require_permission("activities.manage"))],
)
def create_activity(data: ActivityCreate, db: Session = Depends(get_db)):
    activity = Activity(**data.model_dump())
    area = db.scalar(select(Area).where(func.lower(Area.name) == data.area.lower()))
    activity.area_id = area.id if area else None
    db.add(activity)
    db.commit()
    db.refresh(activity)
    return activity
