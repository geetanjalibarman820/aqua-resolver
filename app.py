"""
Aqua Resolver System (Application Logic Layer)
Flask web server handling authentication, complaint lifecycle,
assignments, follow-ups, notifications, and feedback.
"""

import os
from datetime import datetime
from functools import wraps
from flask import Flask, jsonify, redirect, render_template, request, session, url_for
from werkzeug.security import check_password_hash, generate_password_hash

from database import format_complaint_code, get_connection, init_db

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "aqua-resolver-college-project-secret-key")

# Initialize SQLite database and seed demo records on startup
init_db()


def now_str():
    """Return current timestamp formatted for SQLite DATETIME."""
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def login_required(role=None):
    """Decorator to protect routes and enforce role-based access."""
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user_id = session.get("user_id")
            user_role = session.get("role")
            if not user_id or not user_role:
                if request.path.startswith("/api/"):
                    return jsonify({"error": "Authentication required."}), 401
                return redirect(url_for("index"))
            if role and user_role != role:
                if request.path.startswith("/api/"):
                    return jsonify({"error": "Access denied for your role."}), 403
                return redirect(url_for(f"{user_role.lower()}_dashboard"))
            return fn(*args, **kwargs)
        return wrapper
    return decorator


def create_notification(conn, complaint_id, recipient_type, recipient_id, message):
    """Insert a notification record for a Student, Admin, or MaintenanceStaff."""
    conn.execute(
        """
        INSERT INTO Notification (complaint_id, recipient_type, recipient_id, message, sent_at, is_read)
        VALUES (?, ?, ?, ?, ?, 0)
        """,
        (complaint_id, recipient_type, recipient_id, message, now_str()),
    )


def enrich_complaints(conn, rows):
    """Convert complaint SQL rows into dicts with formatted IDs, follow-ups, and feedback."""
    results = []
    for row in rows:
        item = dict(row)
        cid = item["complaint_id"]
        item["complaint_code"] = format_complaint_code(cid)

        followups = conn.execute(
            """
            SELECT followup_id, complaint_id, student_id, message, staff_response, created_at, responded_at
            FROM FollowUp
            WHERE complaint_id = ?
            ORDER BY created_at DESC
            """,
            (cid,),
        ).fetchall()
        item["followups"] = [dict(f) for f in followups]

        feedback = conn.execute(
            """
            SELECT feedback_id, rating, comments, submitted_at
            FROM Feedback
            WHERE complaint_id = ?
            """,
            (cid,),
        ).fetchone()
        item["feedback"] = dict(feedback) if feedback else None
        results.append(item)
    return results


# ==========================================
# PAGE ROUTES (User Interface Layer)
# ==========================================

@app.route("/")
def index():
    """Render landing / login / registration page."""
    return render_template("index.html")


@app.route("/student")
@login_required(role="Student")
def student_dashboard():
    """Render Student dashboard."""
    return render_template("student.html")


@app.route("/admin")
@login_required(role="Admin")
def admin_dashboard():
    """Render Admin dashboard."""
    return render_template("admin.html")


@app.route("/staff")
@login_required(role="MaintenanceStaff")
def staff_dashboard():
    """Render Maintenance Staff dashboard."""
    return render_template("staff.html")


# ==========================================
# AUTHENTICATION & SHARED APIs
# ==========================================

@app.route("/api/register", methods=["POST"])
def register_student():
    """Register a new student account."""
    data = request.get_json(silent=True) or {}
    roll_no = (data.get("roll_no") or "").strip().upper()
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    phone = (data.get("phone") or "").strip()
    password = data.get("password") or ""

    if not all([roll_no, name, email, phone, password]):
        return jsonify({"error": "All registration fields are required."}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters."}), 400

    conn = get_connection()
    try:
        duplicate = conn.execute(
            "SELECT student_id FROM Student WHERE email = ? OR roll_no = ?",
            (email, roll_no),
        ).fetchone()
        if duplicate:
            return jsonify({"error": "A student with this email or roll number already exists."}), 409

        cursor = conn.execute(
            """
            INSERT INTO Student (roll_no, name, email, password, phone)
            VALUES (?, ?, ?, ?, ?)
            """,
            (roll_no, name, email, generate_password_hash(password), phone),
        )
        conn.commit()
        return jsonify({
            "message": "Registration successful! Please log in.",
            "student_id": cursor.lastrowid,
        }), 201
    finally:
        conn.close()


@app.route("/api/login", methods=["POST"])
def login():
    """Authenticate Student, Admin, or MaintenanceStaff and establish session."""
    data = request.get_json(silent=True) or {}
    role = (data.get("role") or "").strip()
    identifier = (data.get("identifier") or "").strip()
    password = data.get("password") or ""

    if not role or not identifier or not password:
        return jsonify({"error": "Role, email/roll number, and password are required."}), 400

    conn = get_connection()
    try:
        user = None
        if role == "Student":
            user = conn.execute(
                "SELECT student_id AS id, name, email, roll_no, phone, password FROM Student WHERE LOWER(email) = LOWER(?) OR UPPER(roll_no) = UPPER(?)",
                (identifier, identifier),
            ).fetchone()
            redirect_url = "/student"
        elif role == "Admin":
            user = conn.execute(
                "SELECT admin_id AS id, name, email, phone, password FROM Admin WHERE LOWER(email) = LOWER(?)",
                (identifier,),
            ).fetchone()
            redirect_url = "/admin"
        elif role == "MaintenanceStaff":
            user = conn.execute(
                "SELECT staff_id AS id, name, email, phone, specialization, availability, password FROM MaintenanceStaff WHERE LOWER(email) = LOWER(?)",
                (identifier,),
            ).fetchone()
            redirect_url = "/staff"
        else:
            return jsonify({"error": "Invalid user role selected."}), 400

        if not user or not check_password_hash(user["password"], password):
            return jsonify({"error": "Invalid credentials. Please check and try again."}), 401

        session.clear()
        session["user_id"] = user["id"]
        session["role"] = role
        session["name"] = user["name"]
        session["email"] = user["email"]

        return jsonify({
            "message": f"Welcome back, {user['name']}!",
            "role": role,
            "redirect": redirect_url,
        })
    finally:
        conn.close()


@app.route("/api/logout", methods=["POST"])
def logout():
    """Log out current user."""
    session.clear()
    return jsonify({"message": "Logged out successfully.", "redirect": "/"})


@app.route("/api/me")
@login_required()
def get_current_user():
    """Return profile details for the authenticated user."""
    role = session["role"]
    uid = session["user_id"]
    conn = get_connection()
    try:
        if role == "Student":
            row = conn.execute(
                "SELECT student_id AS id, roll_no, name, email, phone FROM Student WHERE student_id = ?",
                (uid,),
            ).fetchone()
        elif role == "Admin":
            row = conn.execute(
                "SELECT admin_id AS id, name, email, phone FROM Admin WHERE admin_id = ?",
                (uid,),
            ).fetchone()
        else:
            row = conn.execute(
                "SELECT staff_id AS id, name, email, phone, specialization, availability FROM MaintenanceStaff WHERE staff_id = ?",
                (uid,),
            ).fetchone()

        if not row:
            session.clear()
            return jsonify({"error": "User not found."}), 404

        data = dict(row)
        data["role"] = role
        return jsonify(data)
    finally:
        conn.close()


@app.route("/api/locations")
def list_locations():
    """Return all campus locations."""
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT * FROM Location ORDER BY building, floor_no, room_no"
        ).fetchall()
        return jsonify([dict(r) for r in rows])
    finally:
        conn.close()


@app.route("/api/track/<code_or_id>")
def track_complaint_public(code_or_id):
    """Public complaint tracker by ID (e.g., AR1025 or 1025) for landing page."""
    cleaned = code_or_id.strip().upper().replace("AR", "")
    if not cleaned.isdigit():
        return jsonify({"error": "Please enter a valid Complaint ID (e.g., AR1025)."}), 400

    cid = int(cleaned)
    conn = get_connection()
    try:
        row = conn.execute(
            """
            SELECT c.complaint_id, c.category, c.status, c.created_at, c.resolved_at,
                   c.resolution_remarks,
                   l.building, l.floor_no, l.room_no, l.location_type,
                   ms.name AS staff_name
            FROM Complaint c
            JOIN Location l ON c.location_id = l.location_id
            LEFT JOIN MaintenanceStaff ms ON c.staff_id = ms.staff_id
            WHERE c.complaint_id = ?
            """,
            (cid,),
        ).fetchone()
        if not row:
            return jsonify({"error": f"No complaint found with ID AR{cid}."}), 404

        data = dict(row)
        data["complaint_code"] = format_complaint_code(row["complaint_id"])
        return jsonify(data)
    finally:
        conn.close()


@app.route("/api/notifications")
@login_required()
def get_notifications():
    """Return notifications for the currently logged-in user."""
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT n.*, c.category, c.status
            FROM Notification n
            JOIN Complaint c ON n.complaint_id = c.complaint_id
            WHERE n.recipient_type = ? AND n.recipient_id = ?
            ORDER BY n.sent_at DESC, n.notification_id DESC
            LIMIT 30
            """,
            (session["role"], session["user_id"]),
        ).fetchall()
        items = []
        unread_count = 0
        for r in rows:
            d = dict(r)
            d["complaint_code"] = format_complaint_code(d["complaint_id"])
            if not d["is_read"]:
                unread_count += 1
            items.append(d)
        return jsonify({"unread_count": unread_count, "notifications": items})
    finally:
        conn.close()


@app.route("/api/notifications/read", methods=["POST"])
@login_required()
def mark_notifications_read():
    """Mark one or all notifications as read for current user."""
    data = request.get_json(silent=True) or {}
    nid = data.get("notification_id")
    conn = get_connection()
    try:
        if nid:
            conn.execute(
                """
                UPDATE Notification SET is_read = 1
                WHERE notification_id = ? AND recipient_type = ? AND recipient_id = ?
                """,
                (nid, session["role"], session["user_id"]),
            )
        else:
            conn.execute(
                """
                UPDATE Notification SET is_read = 1
                WHERE recipient_type = ? AND recipient_id = ?
                """,
                (session["role"], session["user_id"]),
            )
        conn.commit()
        return jsonify({"message": "Notifications marked as read."})
    finally:
        conn.close()


# ==========================================
# STUDENT APIs
# ==========================================

@app.route("/api/student/complaints", methods=["GET"])
@login_required(role="Student")
def student_get_complaints():
    """Return all complaints submitted by the logged-in student."""
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT c.*,
                   l.building, l.floor_no, l.room_no, l.location_type,
                   ms.name AS staff_name, ms.phone AS staff_phone, ms.specialization AS staff_specialization
            FROM Complaint c
            JOIN Location l ON c.location_id = l.location_id
            LEFT JOIN MaintenanceStaff ms ON c.staff_id = ms.staff_id
            WHERE c.student_id = ?
            ORDER BY c.created_at DESC, c.complaint_id DESC
            """,
            (session["user_id"],),
        ).fetchall()
        return jsonify(enrich_complaints(conn, rows))
    finally:
        conn.close()


@app.route("/api/student/complaints", methods=["POST"])
@login_required(role="Student")
def student_create_complaint():
    """Validate and store a new water complaint, generating a unique Complaint ID."""
    data = request.get_json(silent=True) or {}
    location_id = data.get("location_id")
    category = (data.get("category") or "").strip()
    description = (data.get("description") or "").strip()

    if not location_id or not category or not description:
        return jsonify({"error": "Location, problem category, and description are required."}), 400
    if len(description) < 10:
        return jsonify({"error": "Please provide a clear description (at least 10 characters)."}), 400

    conn = get_connection()
    try:
        loc = conn.execute("SELECT * FROM Location WHERE location_id = ?", (location_id,)).fetchone()
        if not loc:
            return jsonify({"error": "Selected location does not exist."}), 400

        cursor = conn.execute(
            """
            INSERT INTO Complaint (student_id, location_id, category, description, status, created_at)
            VALUES (?, ?, ?, ?, 'Pending', ?)
            """,
            (session["user_id"], location_id, category, description, now_str()),
        )
        new_id = cursor.lastrowid
        code = format_complaint_code(new_id)

        # Notify all Admins of new complaint
        admins = conn.execute("SELECT admin_id FROM Admin").fetchall()
        for adm in admins:
            create_notification(
                conn,
                new_id,
                "Admin",
                adm["admin_id"],
                f"New complaint {code} ({category}) reported at {loc['building']} {loc['room_no']} by {session['name']}.",
            )

        conn.commit()
        return jsonify({
            "message": f"Complaint submitted successfully! Your Complaint ID is {code}.",
            "complaint_id": new_id,
            "complaint_code": code,
        }), 201
    finally:
        conn.close()


@app.route("/api/student/complaints/<int:complaint_id>/followup", methods=["POST"])
@login_required(role="Student")
def student_submit_followup(complaint_id):
    """Submit a follow-up message on an open complaint."""
    data = request.get_json(silent=True) or {}
    message = (data.get("message") or "").strip()
    if len(message) < 5:
        return jsonify({"error": "Follow-up message must be at least 5 characters."}), 400

    conn = get_connection()
    try:
        comp = conn.execute(
            "SELECT * FROM Complaint WHERE complaint_id = ? AND student_id = ?",
            (complaint_id, session["user_id"]),
        ).fetchone()
        if not comp:
            return jsonify({"error": "Complaint not found."}), 404
        if comp["status"] == "Resolved":
            return jsonify({"error": "This complaint is already resolved. Please submit feedback instead."}), 400

        conn.execute(
            """
            INSERT INTO FollowUp (complaint_id, student_id, message, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (complaint_id, session["user_id"], message, now_str()),
        )
        code = format_complaint_code(complaint_id)

        if comp["staff_id"]:
            create_notification(
                conn,
                complaint_id,
                "MaintenanceStaff",
                comp["staff_id"],
                f"Student follow-up received on {code}: \"{message[:80]}\"",
            )
        else:
            admins = conn.execute("SELECT admin_id FROM Admin").fetchall()
            for adm in admins:
                create_notification(
                    conn,
                    complaint_id,
                    "Admin",
                    adm["admin_id"],
                    f"Student follow-up on unassigned complaint {code}.",
                )

        conn.commit()
        return jsonify({"message": f"Follow-up submitted for {code}."}), 201
    finally:
        conn.close()


@app.route("/api/student/complaints/<int:complaint_id>/feedback", methods=["POST"])
@login_required(role="Student")
def student_submit_feedback(complaint_id):
    """Submit rating and feedback once a complaint is Resolved."""
    data = request.get_json(silent=True) or {}
    rating = data.get("rating")
    comments = (data.get("comments") or "").strip()

    try:
        rating = int(rating)
    except (TypeError, ValueError):
        rating = 0

    if rating < 1 or rating > 5:
        return jsonify({"error": "Please select a rating between 1 and 5 stars."}), 400

    conn = get_connection()
    try:
        comp = conn.execute(
            "SELECT * FROM Complaint WHERE complaint_id = ? AND student_id = ?",
            (complaint_id, session["user_id"]),
        ).fetchone()
        if not comp:
            return jsonify({"error": "Complaint not found."}), 404
        if comp["status"] != "Resolved":
            return jsonify({"error": "Feedback can only be submitted after the complaint is Resolved."}), 400

        existing = conn.execute(
            "SELECT feedback_id FROM Feedback WHERE complaint_id = ?",
            (complaint_id,),
        ).fetchone()
        if existing:
            return jsonify({"error": "Feedback has already been submitted for this complaint."}), 409

        conn.execute(
            """
            INSERT INTO Feedback (complaint_id, rating, comments, submitted_at)
            VALUES (?, ?, ?, ?)
            """,
            (complaint_id, rating, comments, now_str()),
        )
        code = format_complaint_code(complaint_id)

        admins = conn.execute("SELECT admin_id FROM Admin").fetchall()
        for adm in admins:
            create_notification(
                conn,
                complaint_id,
                "Admin",
                adm["admin_id"],
                f"Feedback ({rating}/5 stars) submitted by {session['name']} for {code}.",
            )

        conn.commit()
        return jsonify({"message": "Thank you! Your feedback has been recorded."}), 201
    finally:
        conn.close()


# ==========================================
# ADMIN APIs
# ==========================================

@app.route("/api/admin/overview")
@login_required(role="Admin")
def admin_overview():
    """Return complaint statistics, category breakdown, and feedback average."""
    conn = get_connection()
    try:
        counts = conn.execute(
            """
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending,
                SUM(CASE WHEN status = 'Assigned' THEN 1 ELSE 0 END) AS assigned,
                SUM(CASE WHEN status = 'In Progress' THEN 1 ELSE 0 END) AS in_progress,
                SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) AS resolved
            FROM Complaint
            """
        ).fetchone()

        categories = conn.execute(
            """
            SELECT category, COUNT(*) AS count
            FROM Complaint
            GROUP BY category
            ORDER BY count DESC
            """
        ).fetchall()

        fb = conn.execute(
            "SELECT COUNT(*) AS count, ROUND(AVG(rating), 1) AS avg_rating FROM Feedback"
        ).fetchone()

        staff_counts = conn.execute(
            """
            SELECT
                COUNT(*) AS total_staff,
                SUM(CASE WHEN availability = 'Available' THEN 1 ELSE 0 END) AS available_staff
            FROM MaintenanceStaff
            """
        ).fetchone()

        return jsonify({
            "stats": {
                "total": counts["total"] or 0,
                "pending": counts["pending"] or 0,
                "assigned": counts["assigned"] or 0,
                "in_progress": counts["in_progress"] or 0,
                "resolved": counts["resolved"] or 0,
                "avg_rating": fb["avg_rating"] or 0,
                "feedback_count": fb["count"] or 0,
                "total_staff": staff_counts["total_staff"] or 0,
                "available_staff": staff_counts["available_staff"] or 0,
            },
            "categories": [dict(c) for c in categories],
        })
    finally:
        conn.close()


@app.route("/api/admin/complaints")
@login_required(role="Admin")
def admin_get_complaints():
    """Return all complaints with optional status and search filtering."""
    status = (request.args.get("status") or "").strip()
    query = (request.args.get("q") or "").strip().lower()

    conn = get_connection()
    try:
        sql = """
            SELECT c.*,
                   s.name AS student_name, s.roll_no AS student_roll_no, s.phone AS student_phone,
                   l.building, l.floor_no, l.room_no, l.location_type,
                   ms.name AS staff_name, ms.specialization AS staff_specialization
            FROM Complaint c
            JOIN Student s ON c.student_id = s.student_id
            JOIN Location l ON c.location_id = l.location_id
            LEFT JOIN MaintenanceStaff ms ON c.staff_id = ms.staff_id
            WHERE 1=1
        """
        params = []
        if status and status != "All":
            sql += " AND c.status = ?"
            params.append(status)

        sql += " ORDER BY CASE c.status WHEN 'Pending' THEN 1 WHEN 'Assigned' THEN 2 WHEN 'In Progress' THEN 3 ELSE 4 END, c.created_at DESC"
        rows = conn.execute(sql, params).fetchall()
        items = enrich_complaints(conn, rows)

        if query:
            items = [
                item for item in items
                if query in item["complaint_code"].lower()
                or query in item["category"].lower()
                or query in item["description"].lower()
                or query in item["student_name"].lower()
                or query in item["building"].lower()
            ]
        return jsonify(items)
    finally:
        conn.close()


@app.route("/api/admin/complaints/<int:complaint_id>/assign", methods=["POST"])
@login_required(role="Admin")
def admin_assign_complaint(complaint_id):
    """Assign a complaint to a Maintenance Staff member and send notifications."""
    data = request.get_json(silent=True) or {}
    staff_id = data.get("staff_id")
    if not staff_id:
        return jsonify({"error": "Please select a maintenance staff member."}), 400

    conn = get_connection()
    try:
        comp = conn.execute("SELECT * FROM Complaint WHERE complaint_id = ?", (complaint_id,)).fetchone()
        if not comp:
            return jsonify({"error": "Complaint not found."}), 404

        staff = conn.execute("SELECT * FROM MaintenanceStaff WHERE staff_id = ?", (staff_id,)).fetchone()
        if not staff:
            return jsonify({"error": "Selected staff member not found."}), 404

        new_status = "Assigned" if comp["status"] in ("Pending", "Assigned") else comp["status"]
        conn.execute(
            """
            UPDATE Complaint
            SET admin_id = ?, staff_id = ?, status = ?
            WHERE complaint_id = ?
            """,
            (session["user_id"], staff_id, new_status, complaint_id),
        )

        code = format_complaint_code(complaint_id)
        create_notification(
            conn,
            complaint_id,
            "MaintenanceStaff",
            staff_id,
            f"Complaint {code} ({comp['category']}) has been assigned to you by Admin.",
        )
        create_notification(
            conn,
            complaint_id,
            "Student",
            comp["student_id"],
            f"Your complaint {code} has been assigned to {staff['name']} ({staff['specialization']}).",
        )

        conn.commit()
        return jsonify({"message": f"{code} assigned to {staff['name']}."})
    finally:
        conn.close()


@app.route("/api/admin/staff", methods=["GET", "POST"])
@login_required(role="Admin")
def admin_manage_staff():
    """List or add Maintenance Staff members."""
    conn = get_connection()
    try:
        if request.method == "GET":
            rows = conn.execute(
                """
                SELECT ms.staff_id, ms.name, ms.email, ms.phone, ms.specialization, ms.availability,
                       COUNT(c.complaint_id) AS active_tasks
                FROM MaintenanceStaff ms
                LEFT JOIN Complaint c ON ms.staff_id = c.staff_id AND c.status != 'Resolved'
                GROUP BY ms.staff_id
                ORDER BY ms.name
                """
            ).fetchall()
            return jsonify([dict(r) for r in rows])

        data = request.get_json(silent=True) or {}
        name = (data.get("name") or "").strip()
        email = (data.get("email") or "").strip().lower()
        phone = (data.get("phone") or "").strip()
        specialization = (data.get("specialization") or "").strip()
        password = data.get("password") or "staff123"
        availability = (data.get("availability") or "Available").strip()

        if not all([name, email, phone, specialization]):
            return jsonify({"error": "Name, email, phone, and specialization are required."}), 400

        existing = conn.execute("SELECT staff_id FROM MaintenanceStaff WHERE email = ?", (email,)).fetchone()
        if existing:
            return jsonify({"error": "A staff member with this email already exists."}), 409

        conn.execute(
            """
            INSERT INTO MaintenanceStaff (name, email, password, phone, specialization, availability)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (name, email, generate_password_hash(password), phone, specialization, availability),
        )
        conn.commit()
        return jsonify({"message": f"Maintenance staff {name} added successfully."}), 201
    finally:
        conn.close()


@app.route("/api/admin/staff/<int:staff_id>", methods=["PUT", "DELETE"])
@login_required(role="Admin")
def admin_update_or_delete_staff(staff_id):
    """Update staff availability/specialization or delete a staff member."""
    conn = get_connection()
    try:
        if request.method == "DELETE":
            conn.execute("DELETE FROM MaintenanceStaff WHERE staff_id = ?", (staff_id,))
            conn.commit()
            return jsonify({"message": "Staff member removed."})

        data = request.get_json(silent=True) or {}
        availability = data.get("availability")
        specialization = data.get("specialization")
        if availability:
            conn.execute(
                "UPDATE MaintenanceStaff SET availability = ? WHERE staff_id = ?",
                (availability, staff_id),
            )
        if specialization:
            conn.execute(
                "UPDATE MaintenanceStaff SET specialization = ? WHERE staff_id = ?",
                (specialization, staff_id),
            )
        conn.commit()
        return jsonify({"message": "Staff details updated."})
    finally:
        conn.close()


@app.route("/api/admin/students", methods=["GET", "POST"])
@login_required(role="Admin")
def admin_manage_students():
    """List or add Students."""
    conn = get_connection()
    try:
        if request.method == "GET":
            rows = conn.execute(
                """
                SELECT s.student_id, s.roll_no, s.name, s.email, s.phone,
                       COUNT(c.complaint_id) AS complaint_count
                FROM Student s
                LEFT JOIN Complaint c ON s.student_id = c.student_id
                GROUP BY s.student_id
                ORDER BY s.roll_no
                """
            ).fetchall()
            return jsonify([dict(r) for r in rows])

        data = request.get_json(silent=True) or {}
        roll_no = (data.get("roll_no") or "").strip().upper()
        name = (data.get("name") or "").strip()
        email = (data.get("email") or "").strip().lower()
        phone = (data.get("phone") or "").strip()
        password = data.get("password") or "student123"

        if not all([roll_no, name, email, phone]):
            return jsonify({"error": "Roll number, name, email, and phone are required."}), 400

        dup = conn.execute(
            "SELECT student_id FROM Student WHERE email = ? OR roll_no = ?",
            (email, roll_no),
        ).fetchone()
        if dup:
            return jsonify({"error": "Student with this email or roll number already exists."}), 409

        conn.execute(
            "INSERT INTO Student (roll_no, name, email, password, phone) VALUES (?, ?, ?, ?, ?)",
            (roll_no, name, email, generate_password_hash(password), phone),
        )
        conn.commit()
        return jsonify({"message": f"Student {name} added successfully."}), 201
    finally:
        conn.close()


@app.route("/api/admin/students/<int:student_id>", methods=["DELETE"])
@login_required(role="Admin")
def admin_delete_student(student_id):
    """Remove a student account."""
    conn = get_connection()
    try:
        conn.execute("DELETE FROM Student WHERE student_id = ?", (student_id,))
        conn.commit()
        return jsonify({"message": "Student removed."})
    finally:
        conn.close()


@app.route("/api/admin/locations", methods=["POST"])
@login_required(role="Admin")
def admin_add_location():
    """Add a new campus location."""
    data = request.get_json(silent=True) or {}
    building = (data.get("building") or "").strip()
    room_no = (data.get("room_no") or "").strip()
    location_type = (data.get("location_type") or "").strip()
    try:
        floor_no = int(data.get("floor_no"))
    except (TypeError, ValueError):
        return jsonify({"error": "Floor number must be a valid integer."}), 400

    if not all([building, room_no, location_type]):
        return jsonify({"error": "Building, floor, room, and location type are required."}), 400

    conn = get_connection()
    try:
        conn.execute(
            "INSERT INTO Location (building, floor_no, room_no, location_type) VALUES (?, ?, ?, ?)",
            (building, floor_no, room_no, location_type),
        )
        conn.commit()
        return jsonify({"message": "Location added successfully."}), 201
    finally:
        conn.close()


@app.route("/api/admin/locations/<int:location_id>", methods=["DELETE"])
@login_required(role="Admin")
def admin_delete_location(location_id):
    """Delete a campus location."""
    conn = get_connection()
    try:
        conn.execute("DELETE FROM Location WHERE location_id = ?", (location_id,))
        conn.commit()
        return jsonify({"message": "Location removed."})
    finally:
        conn.close()


@app.route("/api/admin/feedback")
@login_required(role="Admin")
def admin_view_feedback():
    """View all student feedback on resolved complaints."""
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT f.*, c.category, c.description,
                   s.name AS student_name, s.roll_no,
                   l.building, l.room_no,
                   ms.name AS staff_name
            FROM Feedback f
            JOIN Complaint c ON f.complaint_id = c.complaint_id
            JOIN Student s ON c.student_id = s.student_id
            JOIN Location l ON c.location_id = l.location_id
            LEFT JOIN MaintenanceStaff ms ON c.staff_id = ms.staff_id
            ORDER BY f.submitted_at DESC
            """
        ).fetchall()
        items = []
        for r in rows:
            d = dict(r)
            d["complaint_code"] = format_complaint_code(d["complaint_id"])
            items.append(d)
        return jsonify(items)
    finally:
        conn.close()


# ==========================================
# MAINTENANCE STAFF APIs
# ==========================================

@app.route("/api/staff/complaints")
@login_required(role="MaintenanceStaff")
def staff_get_complaints():
    """Return complaints assigned to the logged-in Maintenance Staff member."""
    status = (request.args.get("status") or "").strip()
    conn = get_connection()
    try:
        sql = """
            SELECT c.*,
                   s.name AS student_name, s.roll_no AS student_roll_no, s.phone AS student_phone,
                   l.building, l.floor_no, l.room_no, l.location_type
            FROM Complaint c
            JOIN Student s ON c.student_id = s.student_id
            JOIN Location l ON c.location_id = l.location_id
            WHERE c.staff_id = ?
        """
        params = [session["user_id"]]
        if status and status != "All":
            sql += " AND c.status = ?"
            params.append(status)

        sql += " ORDER BY CASE c.status WHEN 'Assigned' THEN 1 WHEN 'In Progress' THEN 2 ELSE 3 END, c.created_at DESC"
        rows = conn.execute(sql, params).fetchall()
        return jsonify(enrich_complaints(conn, rows))
    finally:
        conn.close()


@app.route("/api/staff/complaints/<int:complaint_id>/status", methods=["PUT"])
@login_required(role="MaintenanceStaff")
def staff_update_status(complaint_id):
    """Update complaint status (In Progress / Resolved) and resolution remarks."""
    data = request.get_json(silent=True) or {}
    new_status = (data.get("status") or "").strip()
    remarks = (data.get("resolution_remarks") or "").strip()

    if new_status not in ("Assigned", "In Progress", "Resolved"):
        return jsonify({"error": "Invalid status value."}), 400

    conn = get_connection()
    try:
        comp = conn.execute(
            "SELECT * FROM Complaint WHERE complaint_id = ? AND staff_id = ?",
            (complaint_id, session["user_id"]),
        ).fetchone()
        if not comp:
            return jsonify({"error": "Assigned complaint not found."}), 404

        if new_status == "Resolved" and not remarks and not comp["resolution_remarks"]:
            return jsonify({"error": "Please enter resolution remarks before marking as Resolved."}), 400

        final_remarks = remarks if remarks else comp["resolution_remarks"]
        resolved_at = now_str() if new_status == "Resolved" else comp["resolved_at"]

        conn.execute(
            """
            UPDATE Complaint
            SET status = ?, resolution_remarks = ?, resolved_at = ?
            WHERE complaint_id = ?
            """,
            (new_status, final_remarks, resolved_at, complaint_id),
        )

        code = format_complaint_code(complaint_id)
        if new_status != comp["status"]:
            create_notification(
                conn,
                complaint_id,
                "Student",
                comp["student_id"],
                f"Your complaint {code} is now '{new_status}' (updated by {session['name']}).",
            )
            if new_status == "Resolved":
                admins = conn.execute("SELECT admin_id FROM Admin").fetchall()
                for adm in admins:
                    create_notification(
                        conn,
                        complaint_id,
                        "Admin",
                        adm["admin_id"],
                        f"Complaint {code} was marked Resolved by {session['name']}.",
                    )

        conn.commit()
        return jsonify({"message": f"Complaint {code} updated to {new_status}."})
    finally:
        conn.close()


@app.route("/api/staff/followups/<int:followup_id>/respond", methods=["POST"])
@login_required(role="MaintenanceStaff")
def staff_respond_followup(followup_id):
    """Respond to a student's follow-up message on an assigned complaint."""
    data = request.get_json(silent=True) or {}
    response_text = (data.get("staff_response") or "").strip()
    if len(response_text) < 3:
        return jsonify({"error": "Please enter a valid response message."}), 400

    conn = get_connection()
    try:
        row = conn.execute(
            """
            SELECT f.*, c.staff_id, c.student_id
            FROM FollowUp f
            JOIN Complaint c ON f.complaint_id = c.complaint_id
            WHERE f.followup_id = ?
            """,
            (followup_id,),
        ).fetchone()
        if not row or row["staff_id"] != session["user_id"]:
            return jsonify({"error": "Follow-up not found for your assigned complaints."}), 404

        conn.execute(
            """
            UPDATE FollowUp
            SET staff_response = ?, responded_at = ?
            WHERE followup_id = ?
            """,
            (response_text, now_str(), followup_id),
        )
        code = format_complaint_code(row["complaint_id"])
        create_notification(
            conn,
            row["complaint_id"],
            "Student",
            row["student_id"],
            f"Staff replied to your follow-up on {code}: \"{response_text[:80]}\"",
        )
        conn.commit()
        return jsonify({"message": f"Response sent to student for {code}."})
    finally:
        conn.close()


@app.route("/api/staff/availability", methods=["PUT"])
@login_required(role="MaintenanceStaff")
def staff_update_availability():
    """Allow staff member to update their own availability status."""
    data = request.get_json(silent=True) or {}
    availability = (data.get("availability") or "").strip()
    if availability not in ("Available", "Busy", "Off Duty"):
        return jsonify({"error": "Invalid availability option."}), 400

    conn = get_connection()
    try:
        conn.execute(
            "UPDATE MaintenanceStaff SET availability = ? WHERE staff_id = ?",
            (availability, session["user_id"]),
        )
        conn.commit()
        return jsonify({"message": f"Availability updated to {availability}."})
    finally:
        conn.close()


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    host = "0.0.0.0" if os.environ.get("PORT") else "127.0.0.1"
    app.run(host=host, port=port, debug=not os.environ.get("PORT"))
