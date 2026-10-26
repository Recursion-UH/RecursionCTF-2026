VIEWER_JS = """
window.addEventListener("message", (event) => {
  const source = document.getElementById("source");
  const preview = document.getElementById("preview");
  if (!source || !preview || event.source !== preview.contentWindow ||
      event.origin !== "http://web:3000" ||
      event.data?.channel !== "reference-desk-preview-result") return;

  source.contentWindow.postMessage({
    channel: "reference-desk-result",
    id: event.data.id,
    operation: event.data.operation,
    result: event.data.result
  }, "*");
});
""".strip()

HELPER_JS = """
(() => {
  const helper = document.currentScript;
  const nonce = helper.nonce;
  let requestSequence = 0;
  const references = new Map();
  const mapGet = Map.prototype.get;
  const mapSet = Map.prototype.set;
  const mapDelete = Map.prototype.delete;
  const Url = URL;

  const renderPreview = (html) => {
    if (typeof html !== "string" || html.length > 16000) return;
    const template = document.createElement("template");
    template.innerHTML = html;

    for (const frame of template.content.querySelectorAll("iframe")) {
      frame.removeAttribute("srcdoc");
      let target;
      try { target = new Url(frame.getAttribute("src") || "", location.href); }
      catch { frame.remove(); continue; }
      if (target.origin !== "https://man7.org" ||
          target.pathname !== "/linux/man-pages/man7/namespaces.7.html") frame.remove();
    }

    for (const inert of template.content.querySelectorAll("script")) {
      const active = document.createElement("script");
      active.nonce = nonce;
      active.textContent = inert.textContent;
      inert.replaceWith(active);
    }
    document.body.replaceChildren(template.content);
  };

  window[nonce] = renderPreview;

  addEventListener("message", (event) => {
    if (event.origin !== "https://man7.org") return;
    const reference = mapGet.call(references, event.data?.id);
    if (!reference || event.source !== reference.frame.contentWindow ||
        event.data?.channel !== "records:response") return;
    mapDelete.call(references, event.data.id);
    parent.postMessage({
      channel: "reference-desk-preview-result",
      id: reference.id,
      operation: reference.operation,
      result: event.data.result
    }, "*");
  });

  const inspect = (root) => {
    const frames = [];
    if (root instanceof HTMLIFrameElement) frames.push(root);
    if (root.querySelectorAll) frames.push(...root.querySelectorAll("iframe"));
    for (const frame of frames) {
      if (frame.dataset.archiveObserved) continue;
      frame.dataset.archiveObserved = "1";
      const source = new Url(frame.getAttribute("src") || "about:blank", location.href);
      if (source.origin !== "https://man7.org" ||
          source.pathname !== "/linux/man-pages/man7/namespaces.7.html") continue;
      frame.addEventListener("load", () => {
        const id = `preview-${++requestSequence}`;
        const operation = frame.archiveOperation || "catalog";
        if (operation !== "catalog" && operation !== "readVerdict") return;
        mapSet.call(references, id, { id, operation, frame });
        frame.contentWindow.postMessage({
          channel: "records:lookup",
          id,
          operation
        }, "https://man7.org");
      }, { once: true });
    }
  };

  const observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) inspect(node);
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
""".strip()
