export function jsonBody(resp) {
  return resp.json().catch(() => null);
}

export async function api(path, opts) {
  return fetch(path, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
}

export function cssVar(name) {
  return getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
}

export const FLEXOKI = [
  "--flexoki-cy",
  "--flexoki-ye",
  "--flexoki-or",
  "--flexoki-gr",
  "--flexoki-bl",
  "--flexoki-pu",
  "--flexoki-ma",
  "--flexoki-re",
];

let ACCOUNT = null;

export function caps() {
  return new Set(ACCOUNT && ACCOUNT.capabilities ? ACCOUNT.capabilities : []);
}

export async function loadAccount() {
  const resp = await api("/account");
  if (!resp.ok) {
    return null;
  }

  ACCOUNT = await resp.json();
  return ACCOUNT;
}

export function titleFor(id) {
  const p = (ACCOUNT && ACCOUNT.plans ? ACCOUNT.plans : []).find(
    (x) => x.id === id,
  );
  return p ? p.name : id;
}

export function paintAccount() {
  if (!ACCOUNT) {
    const nav = document.getElementById("topnav");
    if (nav) {
      nav.hidden = false;
    }

    const out = document.getElementById("logout");
    if (out) {
      out.hidden = true;
    }

    return;
  }

  const badge = document.getElementById("plan-badge");
  if (badge) {
    badge.textContent = ACCOUNT.plan;
  }

  const avatar = document.getElementById("avatar");
  if (avatar) {
    avatar.textContent = (ACCOUNT.username || "-").slice(0, 1).toUpperCase();
  }

  const nav = document.getElementById("topnav");
  if (nav) {
    nav.hidden = true;
  }

  const out = document.getElementById("logout");
  if (out) {
    out.hidden = false;
  }

  const name = document.getElementById("plan-name");
  if (name) {
    name.textContent = titleFor(ACCOUNT.plan);
  }

  const blurb = document.getElementById("plan-blurb");
  if (blurb) {
    const p = (ACCOUNT.plans || []).find((x) => x.id === ACCOUNT.plan);
    if (p) {
      blurb.textContent = p.blurb;
    }
  }

  const locked = (el) => !caps().has(el.getAttribute("data-cap"));
  document.querySelectorAll("[data-cap]").forEach((el) => {
    el.classList.toggle("locked", locked(el));
  });

  // Panels that gate at the panel level are already handled above. For panels
  // that gate per field, lock the whole panel when all its fields are locked,
  // otherwise lock just the locked fields.
  document.querySelectorAll(".panel:not([data-cap])").forEach((panel) => {
    const gated = [...panel.querySelectorAll("[data-cap]")];
    const allLocked = gated.length > 0 && gated.every(locked);
    panel.classList.toggle("locked", allLocked);
    if (allLocked) {
      gated.forEach((el) => el.classList.remove("locked"));
    }
  });

  const readerNote = document.getElementById("reader-note");
  if (readerNote) {
    readerNote.hidden = caps().has("accent-themes");
  }
}

let THEME = null;

export const TOGGLE_KEYS = {
  opt_progress: "progress",
  opt_wrap: "wrap",
  opt_focus: "focus",
};

export async function loadTheme() {
  const resp = await api("/theme");
  if (resp.ok) {
    THEME = await resp.json();
  }
}

function refreshThemeCss() {
  document.querySelectorAll('link[rel="stylesheet"]').forEach((l) => {
    if (
      l.getAttribute("href") &&
      l.getAttribute("href").indexOf("theme.css") !== -1
    ) {
      l.href = "/theme.css?v=" + Date.now();
    }
  });
}

export function applyThemeState() {
  if (!THEME) {
    return;
  }

  const input = document.getElementById("accent");
  if (input && THEME.accent) {
    input.value = THEME.accent;
  }

  document.querySelectorAll(".swatch").forEach((s) => {
    s.classList.toggle("active", s.dataset.color === THEME.accent);
  });

  const preset = document.getElementById("font_preset");
  if (preset && THEME.font_preset) {
    preset.value = THEME.font_preset;
  }

  for (const [id, key] of Object.entries(TOGGLE_KEYS)) {
    const el = document.getElementById(id);
    if (el) {
      el.setAttribute("aria-checked", THEME[key] ? "true" : "false");
    }
  }

  for (const name of [
    "font_url",
    "image_url",
    "custom_css",
    "html_embed",
    "js_snippet",
    "webhook_url",
  ]) {
    const el = document.querySelector('[name="' + name + '"]');
    if (el && THEME[name] != null && !el.value) {
      el.value = THEME[name];
    }
  }
}

export async function saveTheme(patch) {
  const resp = await api("/theme", {
    method: "PATCH",
    body: JSON.stringify(patch),
  });

  const body = await jsonBody(resp);
  if (resp.ok) {
    THEME = { ...(THEME || {}), ...patch };
    refreshThemeCss();
    return true;
  }

  alert((body && body.error) || "HTTP " + resp.status);
  applyThemeState();
  return false;
}

export function initToggles() {
  for (const [id, key] of Object.entries(TOGGLE_KEYS)) {
    const el = document.getElementById(id);
    if (!el) {
      continue;
    }

    el.addEventListener("click", async () => {
      const on = el.getAttribute("aria-checked") !== "true";
      el.setAttribute("aria-checked", on ? "true" : "false");
      await saveTheme({ [key]: on });
    });
  }
}

export function initSwatches() {
  const wrap =
    document.getElementById("swatch-row") ||
    document.getElementById("accent-swatches");

  if (!wrap) {
    return;
  }

  const tokens = [
    "--flexoki-cy",
    "--flexoki-ye",
    "--flexoki-or",
    "--flexoki-gr",
    "--flexoki-bl",
    "--flexoki-pu",
  ];

  const input = document.getElementById("accent");

  for (const token of tokens) {
    const c = cssVar(token);

    const b = document.createElement("button");
    b.type = "button";
    b.className = "swatch";
    b.style.background = c;
    b.dataset.color = c;
    b.title = c;
    b.addEventListener("click", async () => {
      if (input) {
        input.value = c;
      }

      document
        .querySelectorAll(".swatch")
        .forEach((s) => s.classList.remove("active"));

      b.classList.add("active");
      await saveTheme({ accent: c });
    });

    wrap.appendChild(b);
  }
}

export function initLogout() {
  const btn = document.getElementById("logout");
  if (!btn) {
    return;
  }

  btn.addEventListener("click", async () => {
    await api("/logout", { method: "POST" });
    location.href = "/login";
  });
}
