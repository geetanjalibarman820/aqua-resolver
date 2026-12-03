# Aqua Resolver — College Water Complaint Management System

A full-stack web application built with **Python (Flask)**, **SQLite**, **HTML5**, **CSS3**, and **Vanilla JavaScript**, implementing the 3-layer architecture and ER/UML specifications from the Aqua Resolver project report.

## Project Structure (3-Layer Design)

- **`database.py`** *(Database Layer)*: Initializes `aqua_resolver.db` (SQLite) with all ER diagram tables (`Student`, `Admin`, `MaintenanceStaff`, `Location`, `Complaint`, `Notification`, `Feedback`, `FollowUp`) and seeds sample campus data (`AR1021`–`AR1025`).
- **`app.py`** *(AquaResolver System / Logic Layer)*: Flask routes, role-based session authentication, password hashing, unique complaint ID generation (`AR1026+`), complaint assignment, status updates, notifications, follow-ups, and feedback validation.
- **`templates/` & `static/`** *(User Interface Layer)*:
  - `templates/index.html` + `static/js/auth.js`: Landing portal, public Complaint ID tracker, Sign In, and Student Registration.
  - `templates/student.html` + `static/js/student.js`: Report water issues, view status stepper, submit follow-ups, rate resolved complaints, and read alerts.
  - `templates/admin.html` + `static/js/admin.js`: Overview KPIs, complaint assignment, statistics chart, and management of Maintenance Staff, Students, Locations, and Feedback.
  - `templates/staff.html` + `static/js/staff.js`: View assigned complaints, toggle availability, update status (`In Progress` / `Resolved`), add resolution remarks, and reply to student follow-ups.

## How to Run Locally

```powershell
cd C:\Users\USER\.gemini\antigravity\scratch\aqua_resolver
.\.venv\Scripts\python.exe app.py
```

Then open **http://127.0.0.1:5000** in your browser.

## Demo Login Accounts

| Role | Email / Roll No | Password |
|------|-----------------|----------|
| **Student** | `aarav@student.edu` (or `CS2024001`) | `student123` |
| **Admin** | `admin@aquaresolver.edu` | `admin123` |
| **Maintenance Staff** | `ramesh@staff.edu` | `staff123` |

## Deploy 24/7 via GitHub + Render (Shareable Link for Presentation)

> **Note:** GitHub Pages only hosts static HTML/CSS/JS and cannot run Python/Flask. Use GitHub to store the code, then connect it to **Render** (free) or **Railway** to get a 24/7 `https://...` link.

1. Create a new repository on [github.com](https://github.com) named `aqua-resolver`.
2. Upload the project files from `C:\Users\USER\.gemini\antigravity\scratch\aqua_resolver` (skip `.venv` and `aqua_resolver.db` — the database auto-creates on startup):
   - `app.py`, `database.py`, `requirements.txt`, `Procfile`, `render.yaml`, `README.md`
   - `templates/` folder and `static/` folder
3. Go to [render.com](https://render.com) → **Sign in with GitHub** → **New +** → **Web Service** → select `aqua-resolver`.
4. Render auto-reads `render.yaml` (`pip install -r requirements.txt` and `gunicorn app:app`). Click **Deploy Web Service**.
5. Copy your permanent `https://aqua-resolver-xxxx.onrender.com` link and share it!

