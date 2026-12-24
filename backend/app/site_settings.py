import re

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .database import SessionLocal
from .models import Setting

EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

# Every setting the site knows about. To add a new one, add it here;
# it then appears on the admin Settings screen by itself.
SETTINGS = {
    "site_name": {
        "label": "Site name",
        "help": "Shown at the top of every page and in the browser tab.",
        "type": "text", "default": "Hobbyo", "public": True,
        "min_length": 2, "max_length": 50,
    },
    "support_email": {
        "label": "Support email",
        "help": "Shown at the bottom of every page. Leave empty to hide it.",
        "type": "email", "default": "", "public": True,
    },
    "vendor_trial_days": {
        "label": "Vendor free trial (days)",
        "help": "How long a new vendor's free trial lasts.",
        "type": "int", "default": "30", "public": False, "min": 0, "max": 365,
    },
    "vendor_max_activities": {
        "label": "Activities per vendor",
        "help": "The most activities one vendor can list at the same time.",
        "type": "int", "default": "10", "public": False, "min": 1, "max": 100,
    },
    "max_children_per_parent": {
        "label": "Children per parent",
        "help": "The most children one parent account can add.",
        "type": "int", "default": "6", "public": False, "min": 1, "max": 20,
    },
    "grace_period_days": {
        "label": "Grace period after a subscription ends (days)",
        "help": "How long a vendor keeps access after their subscription ends.",
        "type": "int", "default": "7", "public": False, "min": 0, "max": 90,
    },
}


def clean_value(definition: dict, raw: str) -> str:
    value = raw.strip()
    kind = definition["type"]

    if kind == "int":
        try:
            number = int(value)
        except ValueError:
            raise HTTPException(status_code=422, detail="Enter a whole number")
        low, high = definition["min"], definition["max"]
        if not low <= number <= high:
            raise HTTPException(status_code=422, detail=f"Enter a number from {low} to {high}")
        return str(number)

    if kind == "email":
        if value and not EMAIL.match(value):
            raise HTTPException(status_code=422, detail="Enter a valid email address")
        return value

    low, high = definition["min_length"], definition["max_length"]
    if not low <= len(value) <= high:
        raise HTTPException(
            status_code=422, detail=f"Use between {low} and {high} characters"
        )
    return value


def get_setting(db: Session, key: str) -> str:
    row = db.get(Setting, key)
    return row.value if row else SETTINGS[key]["default"]


def get_int_setting(db: Session, key: str) -> int:
    try:
        return int(get_setting(db, key))
    except ValueError:
        return int(SETTINGS[key]["default"])


def seed_settings():
    with SessionLocal() as db:
        have = set(db.scalars(select(Setting.key)))
        for key, definition in SETTINGS.items():
            if key not in have:
                db.add(Setting(key=key, value=definition["default"]))
        db.commit()
