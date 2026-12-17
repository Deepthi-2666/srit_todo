# DearDiary

DearDiary is a private journaling and life-organizing web app built with Django, SQLite (or PostgreSQL), and vanilla HTML, CSS, and JavaScript.

## Project layout

```text
deardiary/
├── config/                 # Django settings and project URLs
├── diary/                  # Models, forms, views, templates, and tests
│   ├── migrations/
│   └── templates/
├── static/
│   ├── css/style.css
│   └── js/script.js
├── private_media/           # User uploads; do not serve this directory publicly
├── manage.py
└── requirements.txt
```

## Run locally in VS Code

Open this folder in VS Code, then open **Terminal → New Terminal** and run:

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

Open <http://127.0.0.1:8000/>. Register an account, or sign in with the superuser credentials. Django uses SQLite by default, and password-reset emails are printed to the development terminal.

If PowerShell prevents virtual-environment activation, run this once in the current terminal and activate again:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
```

Run the automated checks with:

```powershell
python manage.py check
python manage.py test
```

## Configuration

Copy `.env.example` as a reference, then set the listed environment variables in the hosting environment or current terminal. The project does not load `.env` files automatically.

Development settings use SQLite, a development-only secret key, and the console email backend. To use PostgreSQL, install the requirements and set `DATABASE_URL`, for example:

```text
postgresql://deardiary:your-password@localhost:5432/deardiary
```

For production, set `DJANGO_DEBUG=0`, a long random `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, `DJANGO_CSRF_TRUSTED_ORIGINS`, `DATABASE_URL`, and working SMTP settings. Then run:

```powershell
python manage.py migrate --noinput
python manage.py collectstatic --noinput
```

Serve the WSGI application at `config.wsgi:application` with a production server; do not use Django's development server in production. WhiteNoise serves collected static assets. Keep `private_media/` outside any public static or web-server directory: uploaded images, audio, and attachments are delivered by authenticated, owner-checked Django views. JSON backups do not include uploaded media. Configure HTTPS and SMTP before enabling production accounts and password resets.

## Main features

- Django registration, login, password change/reset, and per-user authorization.
- Diary entries with safe rich-text formatting, tags, mood, search, archive/favorites, drafts, and time capsules.
- Memory gallery, mood check-ins, calendar, timeline, recaps, and owner-checked private media.
- CRUD organizers for gratitude, dreams, notes, goals, habits, important dates, future letters, reflections, albums, bucket-list items, and voice notes.
- Optional hashed PIN for the private corner, plus JSON export and restore.
- Responsive light/dark interface with browser-native editor and voice-recording interactions.
