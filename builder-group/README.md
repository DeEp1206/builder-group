# Builder Group Management System

Django REST API (backend) + React with Vite (frontend).

## 1. Backend (Terminal 1)

```bash
cd backend
python -m venv .venv
# Windows:  .venv\Scripts\activate      Mac/Linux:  source .venv/bin/activate
pip install -r requirements.txt
python manage.py makemigrations core
python manage.py migrate
python manage.py seed_demo
python manage.py runserver
```

API runs at http://127.0.0.1:8000/api/  (admin panel: /admin/)

## 2. Frontend (Terminal 2)

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

## 3. Local demo logins (development only)

The seed_demo command creates sample accounts with the shared password demo12345. Do not use these credentials in a live deployment or publish real account passwords. Remove or replace the demo accounts before going live.

| Username | Role |
|----------|------|
| owner    | Group Owner: all sites, everything |
| manager  | Site Manager: 2 assigned sites, approves expenses |
| sales    | Sales Employee: visits, customers, bookings; no finance |
| accounts | Accounts Employee: income, expenses, installments |

## 4. Account registration and approval

From the sign-in page, choose Create account and select an account type:

- Customer: active immediately; can view only their own bookings and payment dues.
- New Manager or Sales registrations cannot sign in until the owner approves the request and assigns one or more sites in Access requests.
- Owner and Accounts: not available for public signup; create or assign these sensitive roles through Django admin.

If a customer's mobile number is already in company records, an owner must link the login to that existing customer record in Django admin so existing bookings are not exposed based only on unverified contact details.

Create real users in /admin/: add a User and Profile with a role and assigned sites
(log in to /admin/ with the owner, or run python manage.py createsuperuser).

## 5. PostgreSQL (optional)

Set these environment variables before `migrate` / `runserver`:
DB_NAME, DB_USER, DB_PASSWORD, DB_HOST. Without DB_NAME, SQLite is used.

## 6. Going live

Set SECRET_KEY, DEBUG=0, ALLOWED_HOSTS, CORS_ORIGINS in the environment, run `npm run build`,
serve `frontend/dist` with Nginx, and run Django with gunicorn behind HTTPS.
