document.addEventListener("DOMContentLoaded", function () {
  const form = document.getElementById("complaintForm");
  if (!form) return;

  form.addEventListener("submit", async function (e) {
    e.preventDefault();

    const submitBtn = document.getElementById("submitBtn");
    submitBtn.disabled = true;
    submitBtn.innerText = "Submitting...";

    const data = {
      title: document.getElementById("title").value.trim(),
      category: document.getElementById("category").value,
      location: document.getElementById("location").value.trim(),
      description: document.getElementById("description").value.trim()
    };

    if (!data.title) {
      showMessage("Please enter a complaint title.", "error");
      resetButton();
      return;
    }
    if (!data.category) {
      showMessage("Please select a category.", "error");
      resetButton();
      return;
    }
    if (!data.location) {
      showMessage("Please enter a location.", "error");
      resetButton();
      return;
    }
    if (!data.description) {
      showMessage("Please enter a description.", "error");
      resetButton();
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
        form.reset();
        loadMyComplaints();
      } else {
        showMessage("Unable to submit your complaint. Please try again.", "error");
      }
    } catch (error) {
      showMessage("Server is currently unavailable. Please try again later.", "error");
    }

    resetButton();

    function resetButton() {
      submitBtn.disabled = false;
      submitBtn.innerText = "Submit Complaint";
    }
  });

  loadMyComplaints();
});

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
  box.style.display = "block";
}

async function loadMyComplaints() {
  const container = document.getElementById("myComplaints");
  if (!container) return;
  try {
    const res = await fetch("/api/complaints");
    const list = await res.json();
    if (!list || list.length === 0) {
      container.innerHTML = "<p>No complaints submitted yet.</p>";
      return;
    }
    container.innerHTML = list.map(c => `
      <div class="complaint-card">
        <strong>${c.title}</strong> - <span>${c.status || 'Pending'}</span>
        <p>${c.description}</p>
        <small>${c.category} | ${c.location}</small>
      </div>
    `).join("");
  } catch (e) {
    container.innerHTML = "<p>Unable to load complaints. Please refresh the page.</p>";
  }
}



