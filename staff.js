/* =========================================================
   Maintenance Staff Dashboard Logic (staff.html)
   ========================================================= */

document.addEventListener("DOMContentLoaded", async () => {
  const user = await initDashboardHeader("MaintenanceStaff");
  if (!user) return;

  const availSel = document.getElementById("myAvailability");
  availSel.value = user.availability || "Available";
  document.getElementById("staffSpecLabel").textContent =
    `Specialization: ${user.specialization} — Inspect location, update status, and resolve complaints`;

  availSel.addEventListener("change", async () => {
    try {
      const res = await apiFetch("/api/staff/availability", {
        method: "PUT",
        body: JSON.stringify({ availability: availSel.value }),
      });
      showToast(res.message);
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  document.getElementById("staffStatusFilter").addEventListener("change", loadStaffComplaints);
  await loadStaffComplaints();
});

async function loadStaffComplaints() {
  const filter = document.getElementById("staffStatusFilter").value;
  const all = await apiFetch("/api/staff/complaints?status=All");

  document.getElementById("staffTotal").textContent = all.length;
  document.getElementById("staffAssigned").textContent = all.filter((c) => c.status === "Assigned").length;
  document.getElementById("staffProgress").textContent = all.filter((c) => c.status === "In Progress").length;
  document.getElementById("staffResolved").textContent = all.filter((c) => c.status === "Resolved").length;

  const list = filter === "All" ? all : all.filter((c) => c.status === filter);
  const container = document.getElementById("staffComplaintList");

  if (!list.length) {
    container.innerHTML = `<div class="empty-state">No complaints found for this filter.</div>`;
    return;
  }

  container.innerHTML = list
    .map((c) => {
      const followupsHtml = c.followups
        .map(
          (f) => `
          <div class="followup-box">
            <div><strong>Student Follow-Up (${escapeHtml(f.created_at)}):</strong> ${escapeHtml(f.message)}</div>
            ${
              f.staff_response
                ? `<div class="followup-reply"><strong>Your Reply (${escapeHtml(f.responded_at)}):</strong> ${escapeHtml(f.staff_response)}</div>`
                : `
                  <div style="display:flex;gap:0.5rem;margin-top:0.5rem;">
                    <input type="text" id="replyInput-${f.followup_id}" placeholder="Write reply to student..." />
                    <button type="button" class="btn btn-primary btn-sm" onclick="respondFollowUp(${f.followup_id})">Reply</button>
                  </div>
                `
            }
          </div>
        `
        )
        .join("");

      const updateFormHtml =
        c.status === "Resolved"
          ? `<div class="remarks-box"><strong>Resolution Remarks:</strong> ${escapeHtml(c.resolution_remarks || "None")} <br/><small>Resolved on ${escapeHtml(c.resolved_at)}</small></div>`
          : `
            <div style="margin-top:0.8rem;padding-top:0.8rem;border-top:1px solid var(--border);display:grid;gap:0.6rem;">
              <div class="form-grid-2">
                <div>
                  <label style="font-size:0.8rem;font-weight:600;">Update Status</label>
                  <select id="statusSel-${c.complaint_id}">
                    <option value="Assigned" ${c.status === "Assigned" ? "selected" : ""}>Assigned</option>
                    <option value="In Progress" ${c.status === "In Progress" ? "selected" : ""}>In Progress</option>
                    <option value="Resolved" ${c.status === "Resolved" ? "selected" : ""}>Resolved</option>
                  </select>
                </div>
                <div>
                  <label style="font-size:0.8rem;font-weight:600;">Resolution Remarks (required to resolve)</label>
                  <input type="text" id="remarksInput-${c.complaint_id}" value="${escapeHtml(c.resolution_remarks || "")}" placeholder="e.g. Replaced pipe joint / cleaned tank" />
                </div>
              </div>
              <div style="display:flex;justify-content:flex-end;">
                <button type="button" class="btn btn-teal btn-sm" onclick="updateComplaintStatus(${c.complaint_id})">
                  Save Status &amp; Remarks
                </button>
              </div>
            </div>
          `;

      return `
        <article class="complaint-item">
          <div class="complaint-top">
            <div>
              <span class="code-pill">${escapeHtml(c.complaint_code)}</span>
              <strong style="margin-left:0.4rem;">${escapeHtml(c.category)}</strong>
            </div>
            ${statusBadge(c.status)}
          </div>

          <div class="complaint-meta">
            <span>📍 <strong>${escapeHtml(c.building)}</strong> • Floor ${c.floor_no} • Room ${escapeHtml(c.room_no)} (${escapeHtml(c.location_type)})</span>
            <span>🎓 ${escapeHtml(c.student_name)} (${escapeHtml(c.student_roll_no)}, 📞 ${escapeHtml(c.student_phone)})</span>
            <span>🕒 Reported: ${escapeHtml(c.created_at)}</span>
          </div>

          <div class="complaint-desc">${escapeHtml(c.description)}</div>
          ${renderStepper(c.status)}
          ${followupsHtml}
          ${updateFormHtml}
        </article>
      `;
    })
    .join("");
}

async function updateComplaintStatus(complaintId) {
  const status = document.getElementById(`statusSel-${complaintId}`).value;
  const remarks = document.getElementById(`remarksInput-${complaintId}`).value;
  try {
    const res = await apiFetch(`/api/staff/complaints/${complaintId}/status`, {
      method: "PUT",
      body: JSON.stringify({ status, resolution_remarks: remarks }),
    });
    showToast(res.message);
    await loadStaffComplaints();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function respondFollowUp(followupId) {
  const input = document.getElementById(`replyInput-${followupId}`);
  const text = input.value.trim();
  if (!text) {
    showToast("Please type a response message.", "error");
    return;
  }
  try {
    const res = await apiFetch(`/api/staff/followups/${followupId}/respond`, {
      method: "POST",
      body: JSON.stringify({ staff_response: text }),
    });
    showToast(res.message);
    await loadStaffComplaints();
  } catch (err) {
    showToast(err.message, "error");
  }
}
