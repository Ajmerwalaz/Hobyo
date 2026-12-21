from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .auth import require_permission
from .database import get_db
from .models import AuditLog, Setting, User
from .schemas import SettingOut, SettingValue
from .site_settings import SETTINGS, clean_value, get_setting

router = APIRouter()


def to_out(db: Session, key: str) -> SettingOut:
    definition = SETTINGS[key]
    return SettingOut(
        key=key,
        label=definition["label"],
        help=definition["help"],
        type=definition["type"],
        value=get_setting(db, key),
        default=definition["default"],
        public=definition["public"],
    )


@router.get("/settings/public")
def public_settings(db: Session = Depends(get_db)):
    # Only settings marked public are ever sent to visitors
    return {
        key: get_setting(db, key)
        for key, definition in SETTINGS.items()
        if definition["public"]
    }


@router.get(
    "/admin/settings",
    response_model=list[SettingOut],
    dependencies=[Depends(require_permission("settings.edit"))],
)
def list_settings(db: Session = Depends(get_db)):
    return [to_out(db, key) for key in SETTINGS]


@router.put("/admin/settings/{key}", response_model=SettingOut)
def update_setting(
    key: str,
    body: SettingValue,
    actor: User = Depends(require_permission("settings.edit")),
    db: Session = Depends(get_db),
):
    if key not in SETTINGS:
        raise HTTPException(status_code=404, detail="Unknown setting")

    new_value = clean_value(SETTINGS[key], body.value)
    row = db.get(Setting, key)
    old_value = row.value if row else SETTINGS[key]["default"]

    if row is None:
        db.add(Setting(key=key, value=new_value, updated_by=actor.id))
    else:
        row.value = new_value
        row.updated_by = actor.id

    if new_value != old_value:
        db.add(
            AuditLog(
                actor_id=actor.id,
                action="setting.update",
                target=key,
                detail=f"{key}: {old_value or '(empty)'} -> {new_value or '(empty)'}",
            )
        )
    db.commit()
    return to_out(db, key)
