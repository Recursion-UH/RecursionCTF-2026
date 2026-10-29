import {
  loadAccount,
  loadTheme,
  paintAccount,
  applyThemeState,
  initSwatches,
  initToggles,
  initLogout,
} from "./js/core.js";
import { authSubmit } from "./js/auth.js";
import { initWorkspace } from "./js/workspace.js";
import { initStudio } from "./js/studio.js";

document.addEventListener("DOMContentLoaded", async () => {
  await loadAccount();
  await loadTheme();
  paintAccount();
  initSwatches();
  initToggles();
  initLogout();
  applyThemeState();

  if (document.getElementById("login-form")) {
    authSubmit("login-form");
  }

  if (document.getElementById("register-form")) {
    authSubmit("register-form");
  }

  initWorkspace();
  initStudio();
});
