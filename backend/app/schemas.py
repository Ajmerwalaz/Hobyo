import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


FeeUnit = Literal["month", "session", "course"]


class ActivityCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    area: str = Field(min_length=2, max_length=100)
    min_age: int = Field(ge=0, le=100)
    max_age: int = Field(ge=0, le=100)
    fee: int = Field(ge=0)
    fee_unit: FeeUnit = "month"
    description: str | None = Field(default=None, max_length=2000)
    category_id: int | None = None

    @model_validator(mode="after")
    def check_ages(self):
        if self.max_age < self.min_age:
            raise ValueError("max_age must not be less than min_age")
        return self


class ActivityOut(ActivityCreate):
    model_config = ConfigDict(from_attributes=True)

    id: int
    area_id: int | None = None
    vendor_name: str | None = None


class AreaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    city: str
    name: str


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str


class MeOut(BaseModel):
    id: uuid.UUID
    email: str | None = None
    full_name: str | None = None
    roles: list[str]
    permissions: list[str]


class AdminUserOut(BaseModel):
    id: uuid.UUID
    email: str | None = None
    roles: list[str]


class RoleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str | None = None


class RoleChange(BaseModel):
    role: str = Field(min_length=1, max_length=50)


class VendorApply(BaseModel):
    business_name: str = Field(min_length=2, max_length=150)
    vendor_type: Literal["studio", "private_teacher", "event_organiser"]
    description: str | None = Field(default=None, max_length=1000)
    phone: str | None = Field(default=None, pattern=r"^\+?[0-9 ]{8,15}$")
    area_id: int | None = None


class VendorOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    business_name: str
    vendor_type: str
    description: str | None = None
    phone: str | None = None
    area_id: int | None = None
    status: str
    rejection_reason: str | None = None
    created_at: datetime


class VendorAdminOut(VendorOut):
    owner_email: str | None = None


class ReasonIn(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class AreaIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    city: str = Field(default="Ahmedabad", min_length=2, max_length=100)


class CategoryIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)


class SettingOut(BaseModel):
    key: str
    label: str
    help: str
    type: str
    value: str
    default: str
    public: bool


class SettingValue(BaseModel):
    value: str = Field(max_length=1000)


class VendorActivityIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    description: str | None = Field(default=None, max_length=2000)
    category_id: int
    area_id: int
    min_age: int = Field(ge=0, le=100)
    max_age: int = Field(ge=0, le=100)
    fee: int = Field(ge=0, le=1000000)
    fee_unit: FeeUnit = "month"

    @model_validator(mode="after")
    def check_ages(self):
        if self.max_age < self.min_age:
            raise ValueError("max_age must not be less than min_age")
        return self


class VendorActivityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str | None = None
    category_id: int | None = None
    area_id: int | None = None
    area: str
    min_age: int
    max_age: int
    fee: int
    fee_unit: str
    status: str
    rejection_reason: str | None = None
    created_at: datetime


class AdminActivityOut(VendorActivityOut):
    vendor_id: int | None = None
    vendor_name: str | None = None


class ChildIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    birth_year: int = Field(ge=1900, le=2200)


class ChildCreate(ChildIn):
    guardian_confirmed: bool
    consent_given: bool


class ChildOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    birth_year: int
    created_at: datetime


class ConsentTextOut(BaseModel):
    version: str
    paragraphs: list[str]
