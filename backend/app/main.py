from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.orm import Session

from .database import Base, SessionLocal, engine, get_db
from .models import Activity
from .schemas import ActivityOut

# Create the tables if they don't exist yet
Base.metadata.create_all(bind=engine)


# Add the sample activities once, only if the table is empty
def seed():
    with SessionLocal() as db:
        if db.scalar(select(Activity.id).limit(1)) is None:
            db.add_all([
                Activity(name="Robotics", area="Satellite", ages="7-15", fee=2500),
                Activity(name="Chess", area="Prahlad Nagar", ages="6-14", fee=800),
                Activity(name="Dance", area="Satellite", ages="5-16", fee=1500),
            ])
            db.commit()


seed()

app = FastAPI(title="Hobbyo API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home():
    return {"message": "Hobbyo API is running"}


@app.get("/activities", response_model=list[ActivityOut])
def list_activities(db: Session = Depends(get_db)):
    return db.scalars(select(Activity).order_by(Activity.id)).all()