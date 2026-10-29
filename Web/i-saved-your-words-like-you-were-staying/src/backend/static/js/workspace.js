import { api, jsonBody } from "./core.js";
import { renderGraph } from "./graph.js";

let NOTE_FILTER = "";

async function refreshSidebar() {
  const list = document.getElementById("notes-list");
  if (!list) {
    return;
  }

  try {
    const resp = await api("/notes");
    if (!resp.ok) {
      return;
    }

    const notes = await resp.json();
    const byTitle = {};

    list.innerHTML = "";

    for (const n of notes) {
      if (!(n.title in byTitle)) {
        byTitle[n.title] = n.id;
      }
    }

    const shown = notes.filter((n) =>
      (n.title || "").toLowerCase().includes(NOTE_FILTER),
    );
    for (const n of shown) {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = "/notes/" + n.id;
      a.textContent = n.title || "note #" + n.id;
      li.appendChild(a);
      list.appendChild(li);
    }

    const count = document.getElementById("note-count");
    if (count) {
      count.textContent = shown.length + " notes";
    }
  } catch (_) {
    /* sidebar is best-effort */
  }

  try {
    const resp = await api("/graph");
    if (resp.ok) renderGraph(await resp.json());
  } catch (_) {
    /* graph is best-effort */
  }
}

export function initWorkspace() {
  const find = document.getElementById("find-note");
  if (find) {
    find.addEventListener("input", () => {
      NOTE_FILTER = find.value.trim().toLowerCase();
      refreshSidebar();
    });

    document.addEventListener("keydown", (e) => {
      if (
        e.key === "/" &&
        document.activeElement.tagName !== "INPUT" &&
        document.activeElement.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        find.focus();
      }
    });
  }

  const refresh = document.getElementById("refresh-notes");
  if (refresh) {
    refresh.addEventListener("click", refreshSidebar);
    refreshSidebar();
  }

  const noteForm = document.getElementById("note-form");
  if (noteForm) {
    noteForm.addEventListener("submit", async (e) => {
      e.preventDefault();

      const prev = document.getElementById("review-result");
      prev.hidden = true;

      const resp = await api("/notes", {
        method: "POST",
        body: JSON.stringify({
          title: noteForm.title.value || "untitled",
          markdown: noteForm.markdown.value,
        }),
      });

      const body = await jsonBody(resp);

      const out = document.getElementById("note-result");
      out.hidden = false;

      if (resp.ok) {
        const id = body.id;

        out.className = "result ok";
        out.textContent = "";

        const lead = document.createElement("span");
        lead.textContent = "saved as ";
        out.appendChild(lead);

        const link = document.createElement("a");
        link.href = "/notes/" + id;
        link.textContent = "note #" + id;
        out.appendChild(link);
        out.appendChild(document.createTextNode(" - "));

        const read = document.createElement("button");
        read.type = "button";
        read.className = "btn btn-sm";
        read.textContent = "request readability review";
        read.addEventListener("click", async () => {
          const pr = await api("/review", {
            method: "POST",
            body: JSON.stringify({ noteId: id }),
          });

          const pj = await jsonBody(pr);
          prev.hidden = false;
          prev.className = "result " + (pr.ok ? "ok" : "err");
          prev.textContent = pr.ok
            ? "review complete - " +
              pj.sections +
              " sections, " +
              pj.overflowBlocks +
              " overflowing blocks"
            : (pj && pj.error) || "HTTP " + pr.status;
        });

        out.appendChild(read);
        noteForm.markdown.value = "";

        refreshSidebar();
      } else {
        out.className = "result err";
        out.textContent = (body && body.error) || "HTTP " + resp.status;
      }
    });
  }
}
