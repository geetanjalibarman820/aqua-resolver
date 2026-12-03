"""
Database layer for Aqua Resolver (College Water Complaint Management System).
Implements the ER diagram tables in SQLite and seeds realistic demo data.
"""

import os
import sqlite3
from datetime import datetime, timedelta
from werkzeug.security import generate_password_hash

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "aqua_resolver.db")


def get_connection():
    """Return a SQLite connection with row_factory and foreign keys enabled."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def format_complaint_code(complaint_id):
    """Format numeric complaint_id into display ID like AR1025."""
    return f"AR{complaint_id}"


def init_db():
    """Create all tables from the ER diagram if they do not exist and seed initial data."""
    conn = get_connection()
    cursor = conn.cursor()

    cursor.executescript(
        """
        CREATE TABLE IF NOT EXISTS Student (
            student_id INTEGER PRIMARY KEY AUTOINCREMENT,
            roll_no VARCHAR(20) NOT NULL UNIQUE,
            name VARCHAR(100) NOT NULL,
            email VARCHAR(100) NOT NULL UNIQUE,
            password VARCHAR(255) NOT NULL,
            phone VARCHAR(15) NOT NULL
        );

        CREATE TABLE IF NOT EXISTS Admin (
            admin_id INTEGER PRIMARY KEY AUTOINCREMENT,
            name VARCHAR(100) NOT NULL,
            email VARCHAR(100) NOT NULL UNIQUE,
            password VARCHAR(255) NOT NULL,
            phone VARCHAR(15) NOT NULL
        );

        CREATE TABLE IF NOT EXISTS MaintenanceStaff (
            staff_id INTEGER PRIMARY KEY AUTOINCREMENT,
            name VARCHAR(100) NOT NULL,
            email VARCHAR(100) NOT NULL UNIQUE,
            password VARCHAR(255) NOT NULL,
            phone VARCHAR(15) NOT NULL,
            specialization VARCHAR(50) NOT NULL,
            availability VARCHAR(20) NOT NULL DEFAULT 'Available'
        );

        CREATE TABLE IF NOT EXISTS Location (
            location_id INTEGER PRIMARY KEY AUTOINCREMENT,
            building VARCHAR(50) NOT NULL,
            floor_no INTEGER NOT NULL,
            room_no VARCHAR(20) NOT NULL,
            location_type VARCHAR(30) NOT NULL
        );

        CREATE TABLE IF NOT EXISTS Complaint (
            complaint_id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id INTEGER NOT NULL,
            location_id INTEGER NOT NULL,
            admin_id INTEGER,
            staff_id INTEGER,
            category VARCHAR(50) NOT NULL,
            description TEXT NOT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'Pending',
            created_at DATETIME NOT NULL,
            resolution_remarks TEXT,
            resolved_at DATETIME,
            FOREIGN KEY (student_id) REFERENCES Student(student_id) ON DELETE CASCADE,
            FOREIGN KEY (location_id) REFERENCES Location(location_id) ON DELETE CASCADE,
            FOREIGN KEY (admin_id) REFERENCES Admin(admin_id) ON DELETE SET NULL,
            FOREIGN KEY (staff_id) REFERENCES MaintenanceStaff(staff_id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS Notification (
            notification_id INTEGER PRIMARY KEY AUTOINCREMENT,
            complaint_id INTEGER NOT NULL,
            recipient_type VARCHAR(20) NOT NULL,
            recipient_id INTEGER NOT NULL,
            message VARCHAR(255) NOT NULL,
            sent_at DATETIME NOT NULL,
            is_read BOOLEAN NOT NULL DEFAULT 0,
            FOREIGN KEY (complaint_id) REFERENCES Complaint(complaint_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS Feedback (
            feedback_id INTEGER PRIMARY KEY AUTOINCREMENT,
            complaint_id INTEGER NOT NULL UNIQUE,
            rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
            comments TEXT,
            submitted_at DATETIME NOT NULL,
            FOREIGN KEY (complaint_id) REFERENCES Complaint(complaint_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS FollowUp (
            followup_id INTEGER PRIMARY KEY AUTOINCREMENT,
            complaint_id INTEGER NOT NULL,
            student_id INTEGER NOT NULL,
            message TEXT NOT NULL,
            staff_response TEXT,
            created_at DATETIME NOT NULL,
            responded_at DATETIME,
            FOREIGN KEY (complaint_id) REFERENCES Complaint(complaint_id) ON DELETE CASCADE,
            FOREIGN KEY (student_id) REFERENCES Student(student_id) ON DELETE CASCADE
        );
        """
    )

    # Seed sample data only if the database is empty
    existing_admin = cursor.execute("SELECT COUNT(*) FROM Admin").fetchone()[0]
    if existing_admin == 0:
        _seed_data(cursor)

    conn.commit()
    conn.close()


def _seed_data(cursor):
    """Populate realistic college water complaint data for demonstration."""
    now = datetime.now()
    fmt = "%Y-%m-%d %H:%M:%S"

    # 1. Admins
    cursor.execute(
        "INSERT INTO Admin (name, email, password, phone) VALUES (?, ?, ?, ?)",
        ("Dr. Rajesh Sharma", "admin@aquaresolver.edu", generate_password_hash("admin123"), "9876500001"),
    )

    # 2. Students
    students = [
        ("CS2024001", "Aarav Patel", "aarav@student.edu", generate_password_hash("student123"), "9876511101"),
        ("CS2024002", "Priya Verma", "priya@student.edu", generate_password_hash("student123"), "9876511102"),
        ("EC2024015", "Rohan Gupta", "rohan@student.edu", generate_password_hash("student123"), "9876511103"),
    ]
    cursor.executemany(
        "INSERT INTO Student (roll_no, name, email, password, phone) VALUES (?, ?, ?, ?, ?)",
        students,
    )

    # 3. Maintenance Staff
    staff_members = [
        ("Ramesh Kumar", "ramesh@staff.edu", generate_password_hash("staff123"), "9876522201", "Plumbing & Leakage", "Available"),
        ("Suresh Yadav", "suresh@staff.edu", generate_password_hash("staff123"), "9876522202", "Water Supply & Pump", "Available"),
        ("Vikram Singh", "vikram@staff.edu", generate_password_hash("staff123"), "9876522203", "Water Cooler & Filter", "Busy"),
    ]
    cursor.executemany(
        "INSERT INTO MaintenanceStaff (name, email, password, phone, specialization, availability) VALUES (?, ?, ?, ?, ?, ?)",
        staff_members,
    )

    # 4. Locations
    locations = [
        ("Boys Hostel A", 2, "204", "Hostel"),
        ("Girls Hostel B", 1, "108", "Hostel"),
        ("Academic Block 1", 3, "302-W", "Washroom"),
        ("Central Library", 1, "Ground-Fountain", "Drinking Water Point"),
        ("Engineering Lab Block", 2, "Chem-Lab-2", "Lab"),
    ]
    cursor.executemany(
        "INSERT INTO Location (building, floor_no, room_no, location_type) VALUES (?, ?, ?, ?)",
        locations,
    )

    # 5. Complaints (start complaint_id at 1021 so IDs look like AR1021..AR1025)
    complaints = [
        (
            1021, 1, 4, 1, 3,
            "Dirty Water",
            "Water coming from the library ground floor RO cooler tastes metallic and looks slightly cloudy.",
            "Resolved",
            (now - timedelta(days=4, hours=5)).strftime(fmt),
            "Replaced RO sediment cartridge and flushed storage tank. TDS verified at 68 ppm.",
            (now - timedelta(days=3, hours=1)).strftime(fmt),
        ),
        (
            1022, 2, 2, 1, 1,
            "Leakage",
            "Continuous pipe leakage behind the washbasin in Girls Hostel B Room 108 corridor.",
            "Resolved",
            (now - timedelta(days=2, hours=8)).strftime(fmt),
            "Tightened angle valve joint and replaced worn rubber washer.",
            (now - timedelta(days=1, hours=20)).strftime(fmt),
        ),
        (
            1023, 3, 3, 1, 2,
            "No Water Supply",
            "No water supply in Academic Block 1 third-floor washroom taps since morning 8:00 AM.",
            "In Progress",
            (now - timedelta(hours=10)).strftime(fmt),
            "Main riser valve check in progress; overhead tank pump motor being inspected.",
            None,
        ),
        (
            1024, 1, 1, 1, 1,
            "Broken Tap/Pipe",
            "Main tap handle broken in Boys Hostel A 2nd floor common washroom causing steady water waste.",
            "Assigned",
            (now - timedelta(hours=5)).strftime(fmt),
            None,
            None,
        ),
        (
            1025, 2, 5, None, None,
            "Low Pressure",
            "Very low water pressure at Chemistry Lab 2 emergency sink and washing stations.",
            "Pending",
            (now - timedelta(hours=2)).strftime(fmt),
            None,
            None,
        ),
    ]
    cursor.executemany(
        """
        INSERT INTO Complaint (
            complaint_id, student_id, location_id, admin_id, staff_id,
            category, description, status, created_at, resolution_remarks, resolved_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        complaints,
    )

    # 6. Feedback (for resolved complaints)
    cursor.execute(
        "INSERT INTO Feedback (complaint_id, rating, comments, submitted_at) VALUES (?, ?, ?, ?)",
        (1021, 5, "Quick response! Water tastes clean and cool again.", (now - timedelta(days=2, hours=18)).strftime(fmt)),
    )
    cursor.execute(
        "INSERT INTO Feedback (complaint_id, rating, comments, submitted_at) VALUES (?, ?, ?, ?)",
        (1022, 4, "Leakage stopped completely. Thank you to the maintenance team.", (now - timedelta(days=1, hours=12)).strftime(fmt)),
    )

    # 7. Follow-up (sample on In Progress complaint AR1023)
    cursor.execute(
        """
        INSERT INTO FollowUp (complaint_id, student_id, message, staff_response, created_at, responded_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            1023, 3,
            "Classes are running on the 3rd floor; could you let us know estimated time for water restoration?",
            "Pump capacitor has been replaced; supply will resume within 30 minutes.",
            (now - timedelta(hours=6)).strftime(fmt),
            (now - timedelta(hours=5)).strftime(fmt),
        ),
    )

    # 8. Notifications
    notifications = [
        (1025, "Admin", 1, "New complaint AR1025 (Low Pressure) submitted by Priya Verma.", (now - timedelta(hours=2)).strftime(fmt), 0),
        (1024, "MaintenanceStaff", 1, "Complaint AR1024 (Broken Tap/Pipe) has been assigned to you.", (now - timedelta(hours=4)).strftime(fmt), 0),
        (1024, "Student", 1, "Your complaint AR1024 has been assigned to Ramesh Kumar.", (now - timedelta(hours=4)).strftime(fmt), 0),
        (1023, "Student", 3, "Your complaint AR1023 status updated to In Progress.", (now - timedelta(hours=7)).strftime(fmt), 0),
        (1021, "Student", 1, "Your complaint AR1021 has been marked Resolved.", (now - timedelta(days=3, hours=1)).strftime(fmt), 1),
    ]
    cursor.executemany(
        """
        INSERT INTO Notification (complaint_id, recipient_type, recipient_id, message, sent_at, is_read)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        notifications,
    )
