/* =========================================================
   Shared JavaScript Helpers for Aqua Resolver
   ========================================================= */

/**
 * Show a temporary toast message at the bottom-right corner.
 */
function showToast(message, type = "success") {
  let toast = document.getElementById("appToast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "appToast";
    toast.className = "toast";
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.className = `toast ${type}`;
  toast.style.display = "block";
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => {
    toast.style.display = "none";
  }, 3500);
}

/**
 * Wrapper around fetch() that parses JSON and throws readable errors.
 */
async function apiFetch(url, options = {}) {
  const config = {
    headers: { "Content-Type": "application/json" },
    ...options,
  };
  const response = await fetch(url, config);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Something went wrong.");
  }
  return data;
}

/**
 * Safely escape HTML characters before rendering user-entered strings.
 */
function escapeHtml(text) {
  if (text === null || text === undefined) return "";
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Render a status badge HTML snippet.
 */
function statusBadge(status) {
  const cls = String(status || "").replace(/\s+/g, "");
  return `<span class="badge badge-${escapeHtml(cls)}">${escapeHtml(status)}</span>`;
}

/**
 * Render the 4-stage complaint progress stepper.
 */
function renderStepper(status) {
  const stages = ["Pending", "Assigned", "In Progress", "Resolved"];
  const idx = stages.indexOf(status);
  return `
    <div class="stepper">
      ${stages
        .map((s, i) => {
          const cls = i < idx ? "done" : i === idx ? "current" : "";
          return `<div class="step ${cls}">${s}</div>`;
        })
        .join("")}
    </div>
  `;
}

/**
 * Load current user details into navbar and handle logout & notifications.
 */
async function initDashboardHeader(expectedRole) {
  const user = await apiFetch("/api/me");
  if (expectedRole && user.role !== expectedRole) {
    window.location.href = "/";
    return null;
  }

  const nameEl = document.getElementById("navUserName");
  const roleEl = document.getElementById("navUserRole");
  if (nameEl) nameEl.textContent = user.name;
  if (roleEl) {
    roleEl.textContent = user.role === "MaintenanceStaff" ? "Staff" : user.role;
  }

  const logoutBtn = document.getElementById("logoutBtn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
      await apiFetch("/api/logout", { method: "POST" });
      window.location.href = "/";
    });
  }

  setupNotifications();
  return user;
}

/**
 * Set up the notification bell dropdown and mark-as-read action.
 */
function setupNotifications() {
  const bellBtn = document.getElementById("notifBellBtn");
  const panel = document.getElementById("notifPanel");
  const markAllBtn = document.getElementById("markAllReadBtn");
  if (!bellBtn || !panel) return;

  bellBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    panel.classList.toggle("open");
  });

  document.addEventListener("click", (e) => {
    if (!panel.contains(e.target) && e.target !== bellBtn) {
      panel.classList.remove("open");
    }
  });

  if (markAllBtn) {
    markAllBtn.addEventListener("click", async () => {
      await apiFetch("/api/notifications/read", {
        method: "POST",
        body: JSON.stringify({}),
      });
      loadNotifications();
    });
  }

  loadNotifications();
}

async function loadNotifications() {
  const countEl = document.getElementById("notifCount");
  const listEl = document.getElementById("notifList");
  if (!countEl || !listEl) return;

  try {
    const data = await apiFetch("/api/notifications");
    if (data.unread_count > 0) {
      countEl.textContent = data.unread_count;
      countEl.classList.remove("hidden");
    } else {
      countEl.classList.add("hidden");
    }

    if (!data.notifications.length) {
      listEl.innerHTML = `<div class="empty-state">No notifications yet.</div>`;
      return;
    }

    listEl.innerHTML = data.notifications
      .map(
        (n) => `
        <div class="notif-item ${n.is_read ? "" : "unread"}">
          <div><span class="code-pill">${escapeHtml(n.complaint_code)}</span> ${escapeHtml(n.message)}</div>
          <div class="notif-time">${escapeHtml(n.sent_at)}</div>
        </div>
      `
      )
      .join("");
  } catch (err) {
    console.error(err);
  }
}
function sayHi(who){
  if(who=='drop'){
    alert("Hi! Main Aqua hoon 💧 Pani ko waste mat karo!");
  }
}
