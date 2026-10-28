const REVIEW_ROUTE = /^http:\/\/web:3000\/review\/[a-f0-9]{32}$/;
const DOCS_ORIGIN = "https://man7.org";
const DOCS_PATH = "/linux/man-pages/man7/namespaces.7.html";
const REVIEW_ORIGIN = "http://web:3000";

if (window === window.top && REVIEW_ROUTE.test(location.href)) {
  browser.runtime.sendMessage({ type: "review-session-open" }).catch(() => {});

  let pendingPreview = null;
  let previewRetries = 0;
  let source = null;
  let preview = null;
  const boundFrames = new WeakSet();

  const bindFrames = () => {
    source ||= document.getElementById("source");
    preview ||= document.getElementById("preview");
    if (preview && !boundFrames.has(preview)) {
      boundFrames.add(preview);
      preview.addEventListener("load", renderPendingPreview);
    }
  };

  const renderPendingPreview = () => {
    bindFrames();
    if (typeof pendingPreview !== "string" || !source || !preview) return;
    let helper;
    let render;
    try {
      helper = preview.contentDocument?.querySelector("script#archive-helper[nonce]");
      if (!helper) {
        if (previewRetries++ < 100) setTimeout(renderPendingPreview, 50);
        return;
      }
      render = preview.contentWindow.wrappedJSObject[helper.nonce];
    } catch {
      if (previewRetries++ < 100) setTimeout(renderPendingPreview, 50);
      return;
    }
    if (typeof render !== "function") {
      if (previewRetries++ < 100) setTimeout(renderPendingPreview, 50);
      return;
    }
    const html = pendingPreview;
    pendingPreview = null;
    previewRetries = 0;
    try { render(html); }
    catch {
      pendingPreview = html;
      if (previewRetries++ < 100) setTimeout(renderPendingPreview, 50);
    }
  };

  const frameObserver = new MutationObserver(bindFrames);
  frameObserver.observe(document, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", bindFrames, { once: true });
  bindFrames();
  addEventListener("message", (event) => {
    bindFrames();
    if (!source || event.source !== source.contentWindow ||
        event.data?.channel !== "records:preview" ||
        typeof event.data.html !== "string" || event.data.html.length > 16000) return;
    pendingPreview = event.data.html;
    previewRetries = 0;
    renderPendingPreview();
  });
}

if (location.origin === DOCS_ORIGIN && location.pathname === DOCS_PATH) {
  addEventListener("message", (event) => {
    if (event.source !== window.parent || event.origin !== REVIEW_ORIGIN) return;
    if (event.data?.channel !== "records:lookup") return;

    const { id, operation } = event.data;
    if (typeof id !== "string" || id.length > 80) return;
    if (operation !== "catalog" && operation !== "readVerdict") return;

    browser.runtime.sendMessage({
      type: "archive-request",
      id,
      request: { op: operation },
    }).then((result) => {
      window.parent.postMessage({
        channel: "records:response",
        id,
        operation,
        result,
      }, REVIEW_ORIGIN);
    }).catch(() => {
      window.parent.postMessage({
        channel: "records:response",
        id,
        operation,
        result: { ok: false, error: "Archive request failed" },
      }, REVIEW_ORIGIN);
    });
  });
}
