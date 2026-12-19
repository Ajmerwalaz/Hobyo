Hobbyo Step 5 files (admin screen: users and roles)

Unzip into a temporary folder, then copy the "backend" and "web" folders into D:\Hobyo and choose Copy and Replace.

backend\app\   routes_admin.py (new)   models.py   schemas.py   main.py   (replaced)
web\src\       AdminUsers.tsx (new)    AuthPanel.tsx   (replaced)

Then: in the backend folder run
  alembic revision --autogenerate -m "add audit log"
read the new file (it must create the audit_log table), then
  alembic upgrade head
Contains no passwords or keys.
