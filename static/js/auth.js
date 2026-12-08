/* =========================================================
   Authentication & Quick Complaint Tracker (index.html)
   ========================================================= */

document.addEventListener("DOMContentLoaded", () => {
  const showLoginTab = document.getElementById("showLoginTab");
  const showRegisterTab = document.getElementById("showRegisterTab");
  const loginForm = document.getElementById("loginForm");
  const registerForm = document.getElementById("registerForm");
  const loginRole = document.getElementById("loginRole");
  const loginIdentifier = document.getElementById("loginIdentifier");
  const identifierLabel = document.getElementById("identifierLabel");

  // Switch between Sign In and Student Register tabs
  showLoginTab.addEventListener("click", () => {
    showLoginTab.classList.add("active");
    showRegisterTab.classList.remove("active");
    loginForm.classList.remove("hidden");
    registerForm.classList.add("hidden");
  });

  showRegisterTab.addEventListener("click", () => {
    showRegisterTab.classList.add("active");
    showLoginTab.classList.remove("active");
    registerForm.classList.remove("hidden");
    loginForm.classList.add("hidden");
  });

  // Update label placeholder when changing role
  loginRole.addEventListener("change", () => {
    if (loginRole.value === "Student") {
      identifierLabel.textContent = "Email or Roll Number";
      loginIdentifier.placeholder = "e.g. aarav@student.edu or CS2024001";
    } else {
      identifierLabel.textContent = "Email Address";
      loginIdentifier.placeholder =
        loginRole.value === "Admin" ? "admin@aquaresolver.edu" : "ramesh@staff.edu";
    }
  });

  // Quick demo credential fill buttons
  const demoMap = {
    student: { role: "Student", id: "aarav@student.edu", pass: "student123" },
    admin: { role: "Admin", id: "admin@aquaresolver.edu", pass: "admin123" },
    staff: { role: "MaintenanceStaff", id: "ramesh@staff.edu", pass: "staff123" },
  };

  document.querySelectorAll("[data-demo]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cfg = demoMap[btn.dataset.demo];
      loginRole.value = cfg.role;
      loginRole.dispatchEvent(new Event("change"));
      loginIdentifier.value = cfg.id;
      document.getElementById("loginPassword").value = cfg.pass;
      showToast(`Filled ${cfg.role} demo credentials — click Sign In!`);
    });
  });

  // Handle Login
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch("/api/login", {
        method: "POST",
        body: JSON.stringify({
          role: loginRole.value,
          identifier: loginIdentifier.value.trim(),
          password: document.getElementById("loginPassword").value,
        }),
      });
      showToast(res.message);
      window.location.href = res.redirect;
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Handle Student Registration
  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch("/api/register", {
        method: "POST",
        body: JSON.stringify({
          roll_no: document.getElementById("regRoll").value,
          phone: document.getElementById("regPhone").value,
          name: document.getElementById("regName").value,
          email: document.getElementById("regEmail").value,
          password: document.getElementById("regPassword").value,
        }),
      });
      showToast(res.message);
      registerForm.reset();
      showLoginTab.click();
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Quick Public Complaint Tracker
  const trackBtn = document.getElementById("quickTrackBtn");
  const trackInput = document.getElementById("quickTrackInput");
  const trackResult = document.getElementById("quickTrackResult");

  async function runQuickTrack() {
    const code = trackInput.value.trim();
    if (!code) {
      showToast("Enter a Complaint ID like AR1025", "error");
      return;
    }
    try {
      const c = await apiFetch(`/api/track/${encodeURIComponent(code)}`);
      trackResult.classList.remove("hidden");
      trackResult.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;">
          <span><span class="code-pill">${escapeHtml(c.complaint_code)}</span> <strong>${escapeHtml(c.category)}</strong></span>
          ${statusBadge(c.status)}
        </div>
        <div style="margin-top:0.45rem;color:#475569;">
          📍 ${escapeHtml(c.building)} (Floor ${c.floor_no}, Room ${escapeHtml(c.room_no)})<br/>
          👷 Assigned Staff: <strong>${escapeHtml(c.staff_name || "Awaiting Assignment")}</strong><br/>
          🕒 Reported: ${escapeHtml(c.created_at)}
        </div>
        ${c.resolution_remarks ? `<div class="remarks-box"><strong>Remarks:</strong> ${escapeHtml(c.resolution_remarks)}</div>` : ""}
      `;
    } catch (err) {
      trackResult.classList.remove("hidden");
      trackResult.innerHTML = `<span style="color:#dc2626;font-weight:600;">${escapeHtml(err.message)}</span>`;
    }
  }

  trackBtn.addEventListener("click", runQuickTrack);
  trackInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      runQuickTrack();
    }
  });
});
