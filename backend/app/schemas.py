import uuid
from datetime import date, datetime, time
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
    phone: str | None = None
    roles: list[str]
    permissions: list[str]


class AdminUserOut(BaseModel):
    id: uuid.UUID
    email: str | None = None
    roles: list[str]
    is_active: bool = True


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


AdmissionMode = Literal["open", "until_start", "paused"]


class SlotIn(BaseModel):
    weekday: int = Field(ge=0, le=6)
    start_time: time
    end_time: time

    @model_validator(mode="after")
    def check_times(self):
        if self.end_time <= self.start_time:
            raise ValueError("A class must end after it starts")
        return self


class SlotOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    weekday: int
    start_time: time
    end_time: time


class BatchIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    start_date: date
    end_date: date
    capacity: int = Field(ge=1, le=200)
    admission_mode: AdmissionMode = "open"
    instructor: str | None = Field(default=None, max_length=100)
    slots: list[SlotIn] = Field(min_length=1, max_length=14)

    @model_validator(mode="after")
    def check_dates_and_slots(self):
        if self.end_date < self.start_date:
            raise ValueError("The end date cannot be before the start date")
        by_day: dict[int, list[SlotIn]] = {}
        for slot in self.slots:
            by_day.setdefault(slot.weekday, []).append(slot)
        for day_slots in by_day.values():
            day_slots.sort(key=lambda x: x.start_time)
            for first, second in zip(day_slots, day_slots[1:]):
                if second.start_time < first.end_time:
                    raise ValueError("Two class times on the same day overlap")
        return self


class BatchOut(BaseModel):
    id: int
    activity_id: int
    name: str
    start_date: date
    end_date: date
    capacity: int
    admission_mode: str
    instructor: str | None = None
    status: str
    slots: list[SlotOut]
    active_count: int
    waitlist_count: int
    seats_left: int
    is_full: bool
    state: str  # upcoming | running | completed | cancelled
    admission_open: bool


class AdmissionIn(BaseModel):
    mode: AdmissionMode


class EnrollIn(BaseModel):
    child_id: int


class EnrollmentOut(BaseModel):
    id: int
    batch_id: int
    child_id: int
    status: str
    waitlist_position: int | None = None
    created_at: datetime


class MyEnrollmentOut(BaseModel):
    id: int
    status: str
    waitlist_position: int | None = None
    child_name: str
    batch_id: int
    batch_name: str
    start_date: date
    end_date: date
    activity_id: int
    activity_name: str
    vendor_name: str | None = None


class StudentOut(BaseModel):
    enrollment_id: int
    child_name: str


class EventCreate(BaseModel):
    title: str = Field(min_length=2, max_length=150)
    poster_url: str | None = Field(default=None, max_length=500)
    join_link: str | None = Field(default=None, max_length=500)
    description: str = Field(min_length=5, max_length=2000)


class EventOut(EventCreate):
    model_config = ConfigDict(from_attributes=True)

    id: int
    submitter_id: uuid.UUID | None = None
    status: str
    rejection_reason: str | None = None
    click_count: int
    created_at: datetime
