import { api, jsonBody } from "./core.js";

export async function authSubmit(formId) {
  const form = document.getElementById(formId);
  if (!form) {
    return;
  }

  const out = document.getElementById("auth-result");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const endpoint = formId === "register-form" ? "/register" : "/login";
    const resp = await api(endpoint, {
      method: "POST",
      body: JSON.stringify({
        username: form.username.value,
        password: form.password.value,
      }),
    });

    if (resp.ok) {
      location.href = "/app";
      return;
    }

    const body = await jsonBody(resp);
    out.hidden = false;
    out.className = "result err";
    out.textContent = (body && body.error) || "HTTP " + resp.status;
  });
}
