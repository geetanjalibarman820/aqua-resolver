/* =========================================================
   Admin Dashboard Logic (admin.html)
   ========================================================= */

let staffCache = [];

document.addEventListener("DOMContentLoaded", async () => {
  await initDashboardHeader("Admin");
  setupAdminTabs();

  document.getElementById("adminSearch").addEventListener("input", loadAdminComplaints);
  document.getElementById("adminStatusFilter").addEventListener("change", loadAdminComplaints);
  document.getElementById("addStaffForm").addEventListener("submit", addStaff);
  document.getElementById("addStudentForm").addEventListener("submit", addStudent);
  document.getElementById("addLocationForm").addEventListener("submit", addLocation);

  await refreshAllAdminData();
});

function setupAdminTabs() {
  const buttons = document.querySelectorAll("#adminTabs .tab-btn");
  const tabs = document.querySelectorAll(".admin-tab");

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      buttons.forEach((b) => b.classList.remove("active"));
      tabs.forEach((t) => t.classList.add("hidden"));
      btn.classList.add("active");
      document.getElementById(btn.dataset.tab).classList.remove("hidden");
    });
  });
}

async function refreshAllAdminData() {
  await Promise.all([
    loadAdminOverview(),
    loadAdminStaff(),
    loadAdminStudents(),
    loadAdminLocations(),
    loadAdminFeedback(),
  ]);
  await loadAdminComplaints();
}

async function loadAdminOverview() {
  const data = await apiFetch("/api/admin/overview");
  const s = data.stats;
  document.getElementById("kpiTotal").textContent = s.total;
  document.getElementById("kpiPending").textContent = s.pending;
  document.getElementById("kpiAssigned").textContent = s.assigned;
  document.getElementById("kpiProgress").textContent = s.in_progress;
  document.getElementById("kpiResolved").textContent = s.resolved;
  document.getElementById("kpiRating").textContent = s.avg_rating ? `${s.avg_rating} ★` : "N/A";

  const chartArea = document.getElementById("categoryChartArea");
  if (!data.categories.length) {
    chartArea.innerHTML = `<div class="empty-state">No complaint statistics available yet.</div>`;
    return;
  }

  const maxCount = Math.max(...data.categories.map((c) => c.count), 1);
  chartArea.innerHTML = `
    <div style="max-width:680px;">
      <p style="font-size:0.88rem;color:var(--muted);margin-bottom:1rem;">
        Total Staff Available: <strong>${s.available_staff} / ${s.total_staff}</strong> •
        Feedback Responses: <strong>${s.feedback_count}</strong>
      </p>
      ${data.categories
        .map((c) => {
          const pct = Math.round((c.count / maxCount) * 100);
          return `
            <div class="bar-row">
              <strong>${escapeHtml(c.category)}</strong>
              <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
              <span>${c.count}</span>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

async function loadAdminComplaints() {
  const status = document.getElementById("adminStatusFilter").value;
  const q = document.getElementById("adminSearch").value.trim();
  const complaints = await apiFetch(
    `/api/admin/complaints?status=${encodeURIComponent(status)}&q=${encodeURIComponent(q)}`
  );

  const tbody = document.getElementById("adminComplaintsBody");
  if (!complaints.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-state">No complaints match your filter.</td></tr>`;
    return;
  }

  const staffOptionsHtml = (selectedId) =>
    `<option value="">Select staff...</option>` +
    staffCache
      .map(
        (st) =>
          `<option value="${st.staff_id}" ${Number(selectedId) === st.staff_id ? "selected" : ""}>
            ${escapeHtml(st.name)} (${escapeHtml(st.specialization)} - ${escapeHtml(st.availability)})
          </option>`
      )
      .join("");

  tbody.innerHTML = complaints
    .map((c) => {
      const assignControl =
        c.status === "Resolved"
          ? `<span style="color:var(--muted);font-size:0.82rem;">Completed</span>`
          : `
            <div style="display:flex;gap:0.4rem;align-items:center;">
              <select id="assignSel-${c.complaint_id}" style="min-width:190px;padding:0.4rem;">
                ${staffOptionsHtml(c.staff_id)}
              </select>
              <button type="button" class="btn btn-primary btn-sm" onclick="assignComplaint(${c.complaint_id})">
                Assign
              </button>
            </div>
          `;

      return `
        <tr>
          <td>
            <span class="code-pill">${escapeHtml(c.complaint_code)}</span>
            <div style="font-size:0.75rem;color:var(--muted);margin-top:0.25rem;">${escapeHtml(c.created_at)}</div>
          </td>
          <td>
            <strong>${escapeHtml(c.student_name)}</strong>
            <div style="font-size:0.78rem;color:var(--muted);">${escapeHtml(c.student_roll_no)}</div>
          </td>
          <td>
            <strong>${escapeHtml(c.building)}</strong>
            <div style="font-size:0.78rem;color:var(--muted);">Floor ${c.floor_no}, ${escapeHtml(c.room_no)}</div>
          </td>
          <td style="max-width:260px;">
            <strong>${escapeHtml(c.category)}</strong>
            <div style="font-size:0.82rem;color:#334155;">${escapeHtml(c.description)}</div>
            ${
              c.resolution_remarks
                ? `<div style="font-size:0.78rem;color:#0f766e;margin-top:0.25rem;">Remarks: ${escapeHtml(c.resolution_remarks)}</div>`
                : ""
            }
          </td>
          <td>${statusBadge(c.status)}</td>
          <td>${escapeHtml(c.staff_name || "Unassigned")}</td>
          <td>${assignControl}</td>
        </tr>
      `;
    })
    .join("");
}

async function assignComplaint(complaintId) {
  const select = document.getElementById(`assignSel-${complaintId}`);
  const staffId = Number(select.value);
  if (!staffId) {
    showToast("Please select a staff member first.", "error");
    return;
  }
  try {
    const res = await apiFetch(`/api/admin/complaints/${complaintId}/assign`, {
      method: "POST",
      body: JSON.stringify({ staff_id: staffId }),
    });
    showToast(res.message);
    await refreshAllAdminData();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function loadAdminStaff() {
  staffCache = await apiFetch("/api/admin/staff");
  const tbody = document.getElementById("staffTableBody");
  if (!staffCache.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-state">No maintenance staff added yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = staffCache
    .map(
      (s) => `
      <tr>
        <td><strong>${escapeHtml(s.name)}</strong></td>
        <td>${escapeHtml(s.specialization)}</td>
        <td>
          ${escapeHtml(s.email)}
          <div style="font-size:0.78rem;color:var(--muted);">${escapeHtml(s.phone)}</div>
        </td>
        <td>${s.active_tasks}</td>
        <td>
          <select style="padding:0.35rem;width:auto;" onchange="updateStaffAvailability(${s.staff_id}, this.value)">
            <option value="Available" ${s.availability === "Available" ? "selected" : ""}>Available</option>
            <option value="Busy" ${s.availability === "Busy" ? "selected" : ""}>Busy</option>
            <option value="Off Duty" ${s.availability === "Off Duty" ? "selected" : ""}>Off Duty</option>
          </select>
        </td>
        <td>
          <button type="button" class="btn btn-danger btn-sm" onclick="deleteStaff(${s.staff_id})">Remove</button>
        </td>
      </tr>
    `
    )
    .join("");
}

async function addStaff(e) {
  e.preventDefault();
  try {
    const res = await apiFetch("/api/admin/staff", {
      method: "POST",
      body: JSON.stringify({
        name: document.getElementById("staffName").value,
        email: document.getElementById("staffEmail").value,
        phone: document.getElementById("staffPhone").value,
        specialization: document.getElementById("staffSpec").value,
        password: document.getElementById("staffPass").value,
      }),
    });
    showToast(res.message);
    e.target.reset();
    document.getElementById("staffPass").value = "staff123";
    await refreshAllAdminData();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function updateStaffAvailability(staffId, availability) {
  try {
    const res = await apiFetch(`/api/admin/staff/${staffId}`, {
      method: "PUT",
      body: JSON.stringify({ availability }),
    });
    showToast(res.message);
    await loadAdminOverview();
    await loadAdminStaff();
    await loadAdminComplaints();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function deleteStaff(staffId) {
  if (!confirm("Remove this maintenance staff member?")) return;
  await apiFetch(`/api/admin/staff/${staffId}`, { method: "DELETE" });
  showToast("Staff member removed.");
  await refreshAllAdminData();
}

async function loadAdminStudents() {
  const students = await apiFetch("/api/admin/students");
  const tbody = document.getElementById("studentsTableBody");
  if (!students.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-state">No students registered.</td></tr>`;
    return;
  }
  tbody.innerHTML = students
    .map(
      (st) => `
      <tr>
        <td><span class="code-pill">${escapeHtml(st.roll_no)}</span></td>
        <td><strong>${escapeHtml(st.name)}</strong></td>
        <td>${escapeHtml(st.email)}</td>
        <td>${escapeHtml(st.phone)}</td>
        <td>${st.complaint_count}</td>
        <td>
          <button type="button" class="btn btn-danger btn-sm" onclick="deleteStudent(${st.student_id})">Remove</button>
        </td>
      </tr>
    `
    )
    .join("");
}

async function addStudent(e) {
  e.preventDefault();
  try {
    const res = await apiFetch("/api/admin/students", {
      method: "POST",
      body: JSON.stringify({
        roll_no: document.getElementById("stuRoll").value,
        name: document.getElementById("stuName").value,
        email: document.getElementById("stuEmail").value,
        phone: document.getElementById("stuPhone").value,
        password: document.getElementById("stuPass").value,
      }),
    });
    showToast(res.message);
    e.target.reset();
    document.getElementById("stuPass").value = "student123";
    await loadAdminStudents();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function deleteStudent(studentId) {
  if (!confirm("Remove this student and their complaints?")) return;
  await apiFetch(`/api/admin/students/${studentId}`, { method: "DELETE" });
  showToast("Student removed.");
  await refreshAllAdminData();
}

async function loadAdminLocations() {
  const locs = await apiFetch("/api/locations");
  const tbody = document.getElementById("locationsTableBody");
  if (!locs.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty-state">No locations added.</td></tr>`;
    return;
  }
  tbody.innerHTML = locs
    .map(
      (l) => `
      <tr>
        <td><strong>${escapeHtml(l.building)}</strong></td>
        <td>Floor ${l.floor_no}</td>
        <td>${escapeHtml(l.room_no)}</td>
        <td>${escapeHtml(l.location_type)}</td>
        <td>
          <button type="button" class="btn btn-danger btn-sm" onclick="deleteLocation(${l.location_id})">Remove</button>
        </td>
      </tr>
    `
    )
    .join("");
}

async function addLocation(e) {
  e.preventDefault();
  try {
    const res = await apiFetch("/api/admin/locations", {
      method: "POST",
      body: JSON.stringify({
        building: document.getElementById("locBuilding").value,
        floor_no: Number(document.getElementById("locFloor").value),
        room_no: document.getElementById("locRoom").value,
        location_type: document.getElementById("locType").value,
      }),
    });
    showToast(res.message);
    e.target.reset();
    document.getElementById("locFloor").value = 1;
    await loadAdminLocations();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function deleteLocation(locationId) {
  if (!confirm("Delete this campus location?")) return;
  await apiFetch(`/api/admin/locations/${locationId}`, { method: "DELETE" });
  showToast("Location removed.");
  await refreshAllAdminData();
}

async function loadAdminFeedback() {
  const items = await apiFetch("/api/admin/feedback");
  const container = document.getElementById("feedbackList");
  if (!items.length) {
    container.innerHTML = `<div class="empty-state">No feedback submitted yet.</div>`;
    return;
  }
  container.innerHTML = items
    .map(
      (f) => `
      <div class="complaint-item">
        <div class="complaint-top">
          <div>
            <span class="code-pill">${escapeHtml(f.complaint_code)}</span>
            <strong style="margin-left:0.4rem;">${escapeHtml(f.category)}</strong>
            <span style="color:var(--muted);font-size:0.84rem;"> — ${escapeHtml(f.building)} (${escapeHtml(f.room_no)})</span>
          </div>
          <span style="color:#f59e0b;font-size:1.05rem;font-weight:700;">
            ${"★".repeat(f.rating)}${"☆".repeat(5 - f.rating)} (${f.rating}/5)
          </span>
        </div>
        <div class="complaint-desc">${escapeHtml(f.comments || "No written comments.")}</div>
        <div class="complaint-meta">
          <span>🎓 Student: ${escapeHtml(f.student_name)} (${escapeHtml(f.roll_no)})</span>
          <span>👷 Resolved By: ${escapeHtml(f.staff_name || "N/A")}</span>
          <span>🕒 ${escapeHtml(f.submitted_at)}</span>
        </div>
      </div>
    `
    )
    .join("");
}
