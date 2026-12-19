import uuid

from pydantic import BaseModel, ConfigDict, Field, model_validator


class ActivityCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    area: str = Field(min_length=2, max_length=100)
    min_age: int = Field(ge=0, le=100)
    max_age: int = Field(ge=0, le=100)
    fee: int = Field(ge=0)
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
