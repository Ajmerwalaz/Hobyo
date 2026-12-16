from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


class Activity(Base):
    __tablename__ = "activities"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    area: Mapped[str] = mapped_column(String(100))
    ages: Mapped[str] = mapped_column(String(20))
    fee: Mapped[int]