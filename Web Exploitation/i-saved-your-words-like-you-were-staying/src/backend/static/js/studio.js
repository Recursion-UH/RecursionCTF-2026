import { api, saveTheme, TOGGLE_KEYS } from "./core.js";

async function loadHookLog() {
  const list = document.getElementById("hook-log");
  if (!list) {
    return;
  }

  const resp = await api("/webhooks/log");
  if (!resp.ok) {
    return;
  }

  const events = await resp.json();
  list.innerHTML = "";

  if (!events.length) {
    const li = document.createElement("li");
    li.textContent = "no deliveries yet";
    list.appendChild(li);
    return;
  }

  for (const ev of events.slice().reverse()) {
    const li = document.createElement("li");
    li.textContent =
      ev.event + " -> note #" + ev.noteId + " (" + ev.endpoint + ")";
    list.appendChild(li);
  }
}

export function initStudio() {
  loadHookLog();

  const preset = document.getElementById("font_preset");
  if (preset) {
    preset.addEventListener("change", () =>
      saveTheme({ font_preset: preset.value }),
    );
  }

  const allowed = (el) => {
    if (el.closest(".panel.locked")) {
      return false;
    }

    const cap = el.closest("[data-cap]");
    return !cap || !cap.classList.contains("locked");
  };

  const themeForm = document.getElementById("theme-form");
  if (themeForm) {
    themeForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const out = document.getElementById("theme-result");
      const body = {};
      for (const name of [
        "accent",
        "font_url",
        "image_url",
        "custom_css",
        "font_preset",
        "html_embed",
        "js_snippet",
        "webhook_url",
      ]) {
        const el = themeForm[name];
        if (!el || !allowed(el)) {
          continue;
        }

        if (name === "accent" && !el.value) {
          continue;
        }

        body[name] = el.value;
      }

      for (const [id, key] of Object.entries(TOGGLE_KEYS)) {
        const el = document.getElementById(id);
        if (el && allowed(el)) {
          body[key] = el.getAttribute("aria-checked") === "true";
        }
      }

      const ok = await saveTheme(body);

      out.hidden = false;
      out.className = "result " + (ok ? "ok" : "err");
      out.textContent = ok
        ? "brand kit saved"
        : "could not save - check your plan";
    });
  }
}
