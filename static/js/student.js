/* =========================================================
   Student Dashboard Logic (student.html)
   ========================================================= */

let allStudentComplaints = [];

document.addEventListener("DOMContentLoaded", async () => {
  await initDashboardHeader("Student");
  await loadLocationsDropdown();
  await loadStudentComplaints();

  document.getElementById("complaintForm").addEventListener("submit", submitNewComplaint);
  document.getElementById("followupForm").addEventListener("submit", submitFollowUp);
  document.getElementById("feedbackForm").addEventListener("submit", submitFeedback);
  document.getElementById("searchInput").addEventListener("input", renderStudentComplaints);
  document.getElementById("statusFilter").addEventListener("change", renderStudentComplaints);

  initStarPicker();
});

async function loadLocationsDropdown() {
  const select = document.getElementById("locationSelect");
  const locations = await apiFetch("/api/locations");
  select.innerHTML = `<option value="">Select location...</option>` + locations
    .map(
      (loc) =>
        `<option value="${loc.location_id}">${escapeHtml(loc.building)} — Floor ${loc.floor_no}, Room ${escapeHtml(loc.room_no)} (${escapeHtml(loc.location_type)})</option>`
    )
    .join("");
}

async function loadStudentComplaints() {
  allStudentComplaints = await apiFetch("/api/student/complaints");
  updateStudentStats();
  renderStudentComplaints();
}

function updateStudentStats() {
  const total = allStudentComplaints.length;
  const open = allStudentComplaints.filter((c) => c.status === "Pending" || c.status === "Assigned").length;
  const progress = allStudentComplaints.filter((c) => c.status === "In Progress").length;
  const resolved = allStudentComplaints.filter((c) => c.status === "Resolved").length;

  document.getElementById("statTotal").textContent = total;
  document.getElementById("statOpen").textContent = open;
  document.getElementById("statProgress").textContent = progress;
  document.getElementById("statResolved").textContent = resolved;
}

function renderStudentComplaints() {
  const container = document.getElementById("studentComplaintList");
  const query = document.getElementById("searchInput").value.trim().toLowerCase();
  const status = document.getElementById("statusFilter").value;

  const filtered = allStudentComplaints.filter((c) => {
    const matchStatus = status === "All" || c.status === status;
    const matchQuery =
      !query ||
      c.complaint_code.toLowerCase().includes(query) ||
      c.category.toLowerCase().includes(query) ||
      c.description.toLowerCase().includes(query) ||
      c.building.toLowerCase().includes(query);
    return matchStatus && matchQuery;
  });

  if (!filtered.length) {
    container.innerHTML = `<div class="empty-state">No complaints match your filter.</div>`;
    return;
  }

  container.innerHTML = filtered
    .map((c) => {
      const followupsHtml = c.followups
        .map(
          (f) => `
          <div class="followup-box">
            <div><strong>Follow-Up (${escapeHtml(f.created_at)}):</strong> ${escapeHtml(f.message)}</div>
            ${
              f.staff_response
                ? `<div class="followup-reply"><strong>Staff Reply (${escapeHtml(f.responded_at)}):</strong> ${escapeHtml(f.staff_response)}</div>`
                : `<div style="margin-top:0.3rem;color:#92400e;font-size:0.78rem;">Awaiting maintenance staff response...</div>`
            }
          </div>
        `
        )
        .join("");

      const feedbackHtml = c.feedback
        ? `<div class="remarks-box" style="border-left-color:#f59e0b;">
             <strong>Your Feedback:</strong> ${"★".repeat(c.feedback.rating)}${"☆".repeat(5 - c.feedback.rating)}
             (${c.feedback.rating}/5)
             ${c.feedback.comments ? ` — "${escapeHtml(c.feedback.comments)}"` : ""}
           </div>`
        : "";

      const actionButtons =
        c.status !== "Resolved"
          ? `<button type="button" class="btn btn-outline btn-sm" onclick="openFollowupModal(${c.complaint_id}, '${escapeHtml(c.complaint_code)}')">📩 Submit Follow-Up</button>`
          : !c.feedback
          ? `<button type="button" class="btn btn-teal btn-sm" onclick="openFeedbackModal(${c.complaint_id}, '${escapeHtml(c.complaint_code)}')">⭐ Give Feedback</button>`
          : "";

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
            <span>📍 ${escapeHtml(c.building)} • Floor ${c.floor_no} • Room ${escapeHtml(c.room_no)}</span>
            <span>🕒 ${escapeHtml(c.created_at)}</span>
            <span>👷 Staff: <strong>${escapeHtml(c.staff_name || "Pending Assignment")}</strong></span>
          </div>

          <div class="complaint-desc">${escapeHtml(c.description)}</div>
          ${renderStepper(c.status)}

          ${
            c.resolution_remarks
              ? `<div class="remarks-box"><strong>Resolution Remarks:</strong> ${escapeHtml(c.resolution_remarks)}</div>`
              : ""
          }
          ${followupsHtml}
          ${feedbackHtml}

          <div style="margin-top:0.75rem;display:flex;gap:0.5rem;justify-content:flex-end;">
            ${actionButtons}
          </div>
        </article>
      `;
    })
    .join("");
}

async function submitNewComplaint(e) {
  e.preventDefault();
  try {
    const res = await apiFetch("/api/student/complaints", {
      method: "POST",
      body: JSON.stringify({
        location_id: Number(document.getElementById("locationSelect").value),
        category: document.getElementById("categorySelect").value,
        description: document.getElementById("descriptionInput").value,
      }),
    });
    showToast(res.message);
    e.target.reset();
    await loadStudentComplaints();
  } catch (err) {
    showToast(err.message, "error");
  }
}

function openFollowupModal(complaintId, code) {
  document.getElementById("followupComplaintId").value = complaintId;
  document.getElementById("followupModalSub").textContent = `Complaint ${code} — Send message to Maintenance Staff`;
  document.getElementById("followupMessage").value = "";
  document.getElementById("followupModal").classList.add("open");
}

async function submitFollowUp(e) {
  e.preventDefault();
  const cid = document.getElementById("followupComplaintId").value;
  try {
    const res = await apiFetch(`/api/student/complaints/${cid}/followup`, {
      method: "POST",
      body: JSON.stringify({
        message: document.getElementById("followupMessage").value,
      }),
    });
    showToast(res.message);
    closeModal("followupModal");
    await loadStudentComplaints();
  } catch (err) {
    showToast(err.message, "error");
  }
}

function initStarPicker() {
  const stars = document.querySelectorAll("#starPicker span");
  const ratingInput = document.getElementById("feedbackRating");

  function paint(val) {
    stars.forEach((s) => {
      s.classList.toggle("active", Number(s.dataset.star) <= val);
    });
  }

  stars.forEach((s) => {
    s.addEventListener("click", () => {
      const val = Number(s.dataset.star);
      ratingInput.value = val;
      paint(val);
    });
  });
  paint(5);
}

function openFeedbackModal(complaintId, code) {
  document.getElementById("feedbackComplaintId").value = complaintId;
  document.getElementById("feedbackModalSub").textContent = `Complaint ${code} — Share your satisfaction rating`;
  document.getElementById("feedbackRating").value = 5;
  document.querySelectorAll("#starPicker span").forEach((s) => s.classList.add("active"));
  document.getElementById("feedbackComments").value = "";
  document.getElementById("feedbackModal").classList.add("open");
}

async function submitFeedback(e) {
  e.preventDefault();
  const cid = document.getElementById("feedbackComplaintId").value;
  try {
    const res = await apiFetch(`/api/student/complaints/${cid}/feedback`, {
      method: "POST",
      body: JSON.stringify({
        rating: Number(document.getElementById("feedbackRating").value),
        comments: document.getElementById("feedbackComments").value,
      }),
    });
    showToast(res.message);
    closeModal("feedbackModal");
    await loadStudentComplaints();
  } catch (err) {
    showToast(err.message, "error");
  }
}
function getMyLocation() {
  if (!navigator.geolocation) {
    alert("Tumhara browser location support nahi karta");
    return;
  }

  document.getElementById("location").value = "Location le rahe hain...";

  navigator.geolocation.getCurrentPosition(async (pos) => {
    let lat = pos.coords.latitude;
    let lon = pos.coords.longitude;

    // 1. Map update karo
    document.getElementById("mapFrame").src = `https://maps.google.com/maps?q=${lat},${lon}&z=17&output=embed`;

    // 2. Lat-Long se College / Block ka naam nikalo (Free)
    try {
      let res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`);
      let data = await res.json();
      let place = data.display_name || `${lat}, ${lon}`;
      document.getElementById("location").value = place;
    } catch(e) {
      document.getElementById("location").value = `${lat}, ${lon}`;
    }
  }, () => {
    alert("Location allow karo - browser me Allow dabao");
    document.getElementById("location").value = "";
  });
}

function closeModal(id) {
  document.getElementById(id).classList.remove("open");
}
// Submit Complaint - Professional Version
document.getElementById("complaintForm").addEventListener("submit", async function(e) {
  e.preventDefault();

  const submitBtn = e.target.querySelector("button[type='submit']");
  submitBtn.disabled = true;
  submitBtn.innerText = "Submitting...";

  const data = {
    title: document.getElementById("title").value.trim(),
    description: document.getElementById("description").value.trim(),
    category: document.getElementById("category").value,
    location: document.getElementById("location").value.trim()
  };

  // Validation
  if (!data.title || !data.description || !data.location) {
    showMessage("Please fill in all required fields.", "error");
    submitBtn.disabled = false;
    submitBtn.innerText = "Submit Complaint";
    return;
  }

  try {
    const res = await fetch("/api/complaints", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });

    if (res.ok) {
      showMessage("Your complaint has been submitted successfully.", "success");
      document.getElementById("complaintForm").reset();
      loadMyComplaints(); // List turant refresh hogi
    } else {
      const err = await res.json().catch(() => ({}));
      showMessage(err.message || "Unable to submit your complaint. Please try again.", "error");
    }
  } catch (error) {
    showMessage("Server is currently unavailable. Please try again later.", "error");
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerText = "Submit Complaint";
  }
});

// Professional Message Box
function showMessage(msg, type) {
  let box = document.getElementById("messageBox");
  if (!box) {
    box = document.createElement("div");
    box.id = "messageBox";
    document.getElementById("complaintForm").prepend(box);
  }
  box.innerText = msg;
  box.style.padding = "12px";
  box.style.borderRadius = "8px";
  box.style.marginBottom = "12px";
  box.style.fontWeight = "500";
  box.style.background = type === "success" ? "#e6f4ea" : "#fdecea";
  box.style.color = type === "success" ? "#137333" : "#a50e0e";
  box.style.border = type === "success" ? "1px solid #a8dab5" : "1px solid #f5c6cb";

  setTimeout(() => { box.style.display = "none"; }, 5000);
  box.style.display = "block";
}

// Load Saved Complaints
async function loadMyComplaints() {
  try {
    const res = await fetch("/api/complaints");
    const list = await res.json();
    const container = document.getElementById("myComplaints");
    if (!container) return;

    if (!list || list.length === 0) {
      container.innerHTML = "<p>No complaints submitted yet.</p>";
      return;
    }

    container.innerHTML = list.map(c => `
      <div style="border:1px solid #ddd; padding:12px; border-radius:8px; margin-bottom:10px;">
        <strong>${c.title}</strong> - <span>${c.status || 'Pending'}</span>
        <p>${c.description}</p>
        <small>${c.category} | ${c.location} | ${c.created_at || ''}</small>
      </div>
    `).join("");
  } catch (e) {
    console.log("Failed to load complaints");
  }
   if (!data.title) {
  showMessage("Please enter a complaint title.", "error");
  return;
}
if (!data.category) {
  showMessage("Please select a category.", "error");
  return;
}
if (!data.location) {
  showMessage("Please select a location.", "error");
  return;
}
if (!data.description) {
  showMessage("Please enter a description.", "error");
  return;
}
}

// Page khulte hi list dikhao
document.addEventListener("DOMContentLoaded", loadMyComplaints);
