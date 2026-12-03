"""
End-to-end verification tests for Aqua Resolver using Flask test_client.
Runs against a temporary isolated SQLite DB so demo data stays clean.
"""

import os
import tempfile
import unittest

import database
import app as aqua_app


class AquaResolverFlowTest(unittest.TestCase):
    def setUp(self):
        self.tmp_dir = tempfile.TemporaryDirectory()
        database.DB_PATH = os.path.join(self.tmp_dir.name, "test_aqua.db")
        database.init_db()
        aqua_app.app.config["TESTING"] = True
        self.client = aqua_app.app.test_client()

    def tearDown(self):
        self.tmp_dir.cleanup()

    def test_full_complaint_lifecycle(self):
        # 1. Public tracker works on seeded AR1025
        res = self.client.get("/api/track/AR1025")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.get_json()["complaint_code"], "AR1025")

        # 2. Register a new student
        res = self.client.post("/api/register", json={
            "roll_no": "IT2024099",
            "name": "Neha Sharma",
            "email": "neha@student.edu",
            "phone": "9998887776",
            "password": "mypassword",
        })
        self.assertEqual(res.status_code, 201)

        # 3. Student logs in and submits a water complaint
        res = self.client.post("/api/login", json={
            "role": "Student",
            "identifier": "IT2024099",
            "password": "mypassword",
        })
        self.assertEqual(res.status_code, 200)

        res = self.client.post("/api/student/complaints", json={
            "location_id": 1,
            "category": "Leakage",
            "description": "Heavy water leakage from pipe near 2nd floor stairs.",
        })
        self.assertEqual(res.status_code, 201)
        cid = res.get_json()["complaint_id"]
        code = res.get_json()["complaint_code"]
        self.assertEqual(code, f"AR{cid}")

        # 4. Admin logs in, checks overview, and assigns complaint to staff 1
        self.client.post("/api/logout")
        res = self.client.post("/api/login", json={
            "role": "Admin",
            "identifier": "admin@aquaresolver.edu",
            "password": "admin123",
        })
        self.assertEqual(res.status_code, 200)

        res = self.client.get("/api/admin/overview")
        self.assertEqual(res.status_code, 200)
        self.assertGreaterEqual(res.get_json()["stats"]["total"], 6)

        res = self.client.post(f"/api/admin/complaints/{cid}/assign", json={"staff_id": 1})
        self.assertEqual(res.status_code, 200)

        # 5. Student submits follow-up
        self.client.post("/api/logout")
        self.client.post("/api/login", json={
            "role": "Student",
            "identifier": "neha@student.edu",
            "password": "mypassword",
        })
        res = self.client.post(f"/api/student/complaints/{cid}/followup", json={
            "message": "Water is spreading onto the corridor floor.",
        })
        self.assertEqual(res.status_code, 201)

        # Feedback before resolution must fail
        res = self.client.post(f"/api/student/complaints/{cid}/feedback", json={
            "rating": 5, "comments": "Too early",
        })
        self.assertEqual(res.status_code, 400)

        # 6. Maintenance Staff logs in, updates to In Progress, replies to follow-up, and resolves
        self.client.post("/api/logout")
        res = self.client.post("/api/login", json={
            "role": "MaintenanceStaff",
            "identifier": "ramesh@staff.edu",
            "password": "staff123",
        })
        self.assertEqual(res.status_code, 200)

        staff_complaints = self.client.get("/api/staff/complaints").get_json()
        target = next(c for c in staff_complaints if c["complaint_id"] == cid)
        followup_id = target["followups"][0]["followup_id"]

        res = self.client.put(f"/api/staff/complaints/{cid}/status", json={
            "status": "In Progress",
            "resolution_remarks": "Inspecting main valve.",
        })
        self.assertEqual(res.status_code, 200)

        res = self.client.post(f"/api/staff/followups/{followup_id}/respond", json={
            "staff_response": "Shut off branch valve; replacing elbow joint now.",
        })
        self.assertEqual(res.status_code, 200)

        res = self.client.put(f"/api/staff/complaints/{cid}/status", json={
            "status": "Resolved",
            "resolution_remarks": "Replaced cracked elbow joint and tested pressure.",
        })
        self.assertEqual(res.status_code, 200)

        # 7. Student logs back in, checks notifications, and submits feedback
        self.client.post("/api/logout")
        self.client.post("/api/login", json={
            "role": "Student",
            "identifier": "neha@student.edu",
            "password": "mypassword",
        })
        notifs = self.client.get("/api/notifications").get_json()
        self.assertGreater(notifs["unread_count"], 0)

        res = self.client.post(f"/api/student/complaints/{cid}/feedback", json={
            "rating": 5,
            "comments": "Fast repair and clear update!",
        })
        self.assertEqual(res.status_code, 201)

        # Duplicate feedback must be rejected
        res = self.client.post(f"/api/student/complaints/{cid}/feedback", json={
            "rating": 4,
            "comments": "Duplicate",
        })
        self.assertEqual(res.status_code, 409)

        # 8. Verify HTML page routes render cleanly for respective roles
        res = self.client.get("/student")
        self.assertEqual(res.status_code, 200)
        self.client.post("/api/logout")
        self.client.post("/api/login", json={
            "role": "Admin", "identifier": "admin@aquaresolver.edu", "password": "admin123",
        })
        self.assertEqual(self.client.get("/admin").status_code, 200)
        self.assertEqual(self.client.get("/api/admin/feedback").status_code, 200)
        self.client.post("/api/logout")
        self.client.post("/api/login", json={
            "role": "MaintenanceStaff", "identifier": "ramesh@staff.edu", "password": "staff123",
        })
        self.assertEqual(self.client.get("/staff").status_code, 200)


if __name__ == "__main__":
    unittest.main(verbosity=2)
