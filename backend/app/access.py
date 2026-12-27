from sqlalchemy import select

from .database import SessionLocal
from .models import Permission, Role, RolePermission

ROLES = {
    "customer": "Parents and other people looking for activities",
    "vendor": "Studios, teachers and organisers offering activities",
    "super_admin": "Full access to the admin pages",
}

PERMISSIONS = {
    "users.view": "See the list of users",
    "roles.assign": "Grant and revoke roles",
    "vendors.approve": "Approve or reject vendors",
    "plans.edit": "Create and edit subscription plans",
    "promotions.edit": "Create and edit promotions",
    "activities.manage": "Add and edit any activity",
    "portal.preview": "Preview the portal as a customer, vendor or guest",
    "catalogue.manage": "Add, rename and delete areas and categories",
    "settings.edit": "Change site settings",
    "users.disable": "Disable and re-enable user accounts",
    "users.delete": "Permanently delete user accounts",
}


def seed_access():
    with SessionLocal() as db:
        roles = {r.name: r for r in db.scalars(select(Role))}
        for name, description in ROLES.items():
            if name not in roles:
                role = Role(name=name, description=description)
                db.add(role)
                roles[name] = role

        perms = {p.code: p for p in db.scalars(select(Permission))}
        for code, description in PERMISSIONS.items():
            if code not in perms:
                perm = Permission(code=code, description=description)
                db.add(perm)
                perms[code] = perm
        db.flush()

        # The super admin role holds every permission
        have = {
            (rp.role_id, rp.permission_id) for rp in db.scalars(select(RolePermission))
        }
        for perm in perms.values():
            if (roles["super_admin"].id, perm.id) not in have:
                db.add(
                    RolePermission(
                        role_id=roles["super_admin"].id, permission_id=perm.id
                    )
                )
        db.commit()
