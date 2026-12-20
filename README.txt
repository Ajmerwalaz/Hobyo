Hobbyo Step 6 files (vendor application and approval)

Unzip into a temporary folder, then copy the "backend" and "web" folders into D:\Hobyo and choose Copy and Replace.

backend\app\   routes_vendors.py (new)   models.py   schemas.py   main.py   (replaced)
web\src\       VendorApply.tsx (new)   AdminVendors.tsx (new)   AuthPanel.tsx (replaced)

Then, in the backend folder:
  alembic revision --autogenerate -m "add vendors"
Read the new file (it must create the vendors table), then
  alembic upgrade head
Contains no passwords or keys.
