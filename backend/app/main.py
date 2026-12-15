from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="Hobbyo API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

ACTIVITIES = [
    {"id": 1, "name": "Robotics", "area": "Satellite", "ages": "7-15", "fee": 2500},
    {"id": 2, "name": "Chess", "area": "Prahlad Nagar", "ages": "6-14", "fee": 800},
    {"id": 3, "name": "Dance", "area": "Satellite", "ages": "5-16", "fee": 1500},
]

@app.get("/")
def home():
    return {"message": "Hobbyo API is running"}

@app.get("/activities")
def list_activities():
    return ACTIVITIES