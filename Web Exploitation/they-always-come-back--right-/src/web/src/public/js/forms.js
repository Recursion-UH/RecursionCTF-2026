document.querySelectorAll("form[data-api]").forEach((form) => {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (form.dataset.confirm && !window.confirm(form.dataset.confirm)) {
      return;
    }

    const submit = form.querySelector('[type="submit"]');
    if (submit) {
      submit.disabled = true;
    }

    const body = Object.fromEntries(new FormData(form));
    for (const key of ["planId", "productId"]) {
      if (key in body) {
        body[key] = Number(body[key]);
      }
    }

    if ("price" in body) {
      body.price = Number(body.price);
    }

    for (const field of form.elements) {
      if (field.type === "checkbox") {
        body[field.name] = field.checked;
      }
    }

    try {
      const response = await fetch(form.action, {
        method: (form.dataset.method || form.method).toUpperCase(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(payload.message || "Request failed. Please try again.");
      }

      const isAdmin = payload.user && payload.user.role === "ADMIN";
      location.assign(
        isAdmin && form.dataset.adminSuccess
          ? form.dataset.adminSuccess
          : form.dataset.success || "/app",
      );
    } catch (error) {
      showFormError(form, error.message);
      if (submit) {
        submit.disabled = false;
      }
    }
  });
});

function showFormError(form, message) {
  let alert = form.querySelector("[data-form-error]");
  if (!alert) {
    alert = document.createElement("div");
    alert.className = "alert alert-error mb-16";
    alert.setAttribute("data-form-error", "");
    form.prepend(alert);
  }

  alert.textContent = message;
}
