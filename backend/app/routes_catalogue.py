from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session

from .auth import require_permission
from .database import get_db
from .models import Activity, Area, AuditLog, Category, User
from .schemas import AreaIn, AreaOut, CategoryIn, CategoryOut
from .utils import slugify

router = APIRouter(prefix="/admin")


def audit(db: Session, actor: User, action: str, target: str, detail: str):
    db.add(AuditLog(actor_id=actor.id, action=action, target=target, detail=detail))


# ---------- Areas ----------

def area_name_taken(db: Session, name: str, city: str, ignore_id: int | None = None) -> bool:
    query = select(Area.id).where(
        func.lower(Area.name) == name.lower(), func.lower(Area.city) == city.lower()
    )
    if ignore_id is not None:
        query = query.where(Area.id != ignore_id)
    return db.scalar(query) is not None


@router.post("/areas", response_model=AreaOut, status_code=201)
def create_area(
    body: AreaIn,
    actor: User = Depends(require_permission("catalogue.manage")),
    db: Session = Depends(get_db),
):
    name, city = body.name.strip(), body.city.strip()
    if area_name_taken(db, name, city):
        raise HTTPException(status_code=409, detail="That area already exists")
    area = Area(name=name, city=city)
    db.add(area)
    db.flush()
    audit(db, actor, "area.create", str(area.id), f"Area {name} added")
    db.commit()
    db.refresh(area)
    return area


@router.put("/areas/{area_id}", response_model=AreaOut)
def rename_area(
    area_id: int,
    body: AreaIn,
    actor: User = Depends(require_permission("catalogue.manage")),
    db: Session = Depends(get_db),
):
    area = db.get(Area, area_id)
    if area is None:
        raise HTTPException(status_code=404, detail="Area not found")
    name, city = body.name.strip(), body.city.strip()
    if area_name_taken(db, name, city, ignore_id=area.id):
        raise HTTPException(status_code=409, detail="That area already exists")

    old_name = area.name
    area.name, area.city = name, city
    # Activities still keep the area name as text too, so keep it in step
    db.execute(update(Activity).where(Activity.area_id == area.id).values(area=name))
    audit(db, actor, "area.rename", str(area.id), f"Area {old_name} changed to {name}")
    db.commit()
    db.refresh(area)
    return area


@router.delete("/areas/{area_id}", status_code=204)
def delete_area(
    area_id: int,
    actor: User = Depends(require_permission("catalogue.manage")),
    db: Session = Depends(get_db),
):
    area = db.get(Area, area_id)
    if area is None:
        raise HTTPException(status_code=404, detail="Area not found")
    used = db.scalar(
        select(func.count())
        .select_from(Activity)
        .where(or_(Activity.area_id == area.id, func.lower(Activity.area) == area.name.lower()))
    )
    if used:
        raise HTTPException(status_code=409, detail=f"{used} activities use this area")
    name = area.name
    db.delete(area)
    audit(db, actor, "area.delete", str(area_id), f"Area {name} deleted")
    db.commit()


# ---------- Categories ----------

def category_taken(db: Session, name: str, slug: str, ignore_id: int | None = None) -> bool:
    query = select(Category.id).where(
        or_(func.lower(Category.name) == name.lower(), Category.slug == slug)
    )
    if ignore_id is not None:
        query = query.where(Category.id != ignore_id)
    return db.scalar(query) is not None


@router.post("/categories", response_model=CategoryOut, status_code=201)
def create_category(
    body: CategoryIn,
    actor: User = Depends(require_permission("catalogue.manage")),
    db: Session = Depends(get_db),
):
    name = body.name.strip()
    slug = slugify(name)
    if not slug:
        raise HTTPException(status_code=422, detail="Use letters or numbers in the name")
    if category_taken(db, name, slug):
        raise HTTPException(status_code=409, detail="That category already exists")
    category = Category(name=name, slug=slug)
    db.add(category)
    db.flush()
    audit(db, actor, "category.create", str(category.id), f"Category {name} added")
    db.commit()
    db.refresh(category)
    return category


@router.put("/categories/{category_id}", response_model=CategoryOut)
def rename_category(
    category_id: int,
    body: CategoryIn,
    actor: User = Depends(require_permission("catalogue.manage")),
    db: Session = Depends(get_db),
):
    category = db.get(Category, category_id)
    if category is None:
        raise HTTPException(status_code=404, detail="Category not found")
    name = body.name.strip()
    slug = slugify(name)
    if not slug:
        raise HTTPException(status_code=422, detail="Use letters or numbers in the name")
    if category_taken(db, name, slug, ignore_id=category.id):
        raise HTTPException(status_code=409, detail="That category already exists")

    old_name = category.name
    category.name, category.slug = name, slug
    audit(db, actor, "category.rename", str(category.id), f"Category {old_name} changed to {name}")
    db.commit()
    db.refresh(category)
    return category


@router.delete("/categories/{category_id}", status_code=204)
def delete_category(
    category_id: int,
    actor: User = Depends(require_permission("catalogue.manage")),
    db: Session = Depends(get_db),
):
    category = db.get(Category, category_id)
    if category is None:
        raise HTTPException(status_code=404, detail="Category not found")
    used = db.scalar(
        select(func.count()).select_from(Activity).where(Activity.category_id == category.id)
    )
    if used:
        raise HTTPException(status_code=409, detail=f"{used} activities use this category")
    name = category.name
    db.delete(category)
    audit(db, actor, "category.delete", str(category_id), f"Category {name} deleted")
    db.commit()
