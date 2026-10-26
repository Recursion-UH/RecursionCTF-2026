let nativePort = null;
let pending = new Map();
let reviewSessions = new Map();
let requestSequence = 0;

function connectNative() {
  if (nativePort) return nativePort;

  nativePort = browser.runtime.connectNative("net.recursion.referencedesk");
  nativePort.onMessage.addListener((message) => {
    const complete = pending.get(message.id);
    if (!complete) return;
    pending.delete(message.id);
    complete(message.response);
  });
  nativePort.onDisconnect.addListener(() => {
    const error = browser.runtime.lastError?.message || "Archive service disconnected";
    nativePort = null;
    for (const complete of pending.values()) complete({ ok: false, error });
    pending.clear();
    reviewSessions.clear();
  });
  return nativePort;
}

function requestNative(request) {
  const port = connectNative();
  const id = `native-${Date.now()}-${++requestSequence}`;

  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      if (!pending.has(id)) return;
      pending.delete(id);
      resolve({ ok: false, error: "Archive service timed out" });
    }, 3000);

    pending.set(id, (response) => {
      clearTimeout(timeout);
      resolve(response);
    });
    port.postMessage({ id, request });
  });
}

browser.runtime.onMessage.addListener((message, sender) => {
  if (message?.type === "review-session-open") {
    const isReviewPage = /^http:\/\/web:3000\/review\/[a-f0-9]{32}$/.test(sender.url || "");
    if (sender.frameId !== 0 || !isReviewPage) {
      return Promise.resolve({ ok: false, error: "Reviewer page required" });
    }
    if (typeof sender.tab?.id !== "number") {
      return Promise.resolve({ ok: false, error: "Reviewer tab required" });
    }

    const opening = requestNative({ op: "openCase", case: "review" }).then((result) => {
      if (result?.ok && typeof result.lease === "string") return result.lease;
      return null;
    });
    reviewSessions.set(sender.tab.id, opening);
    return opening.then((lease) => ({ ok: Boolean(lease) }));
  }

  if (message?.type !== "archive-request") return undefined;

  if (typeof sender.tab?.id !== "number") {
    return Promise.resolve({ ok: false, error: "Reviewer tab required" });
  }
  if (typeof message.id !== "string" || message.id.length > 80) {
    return Promise.resolve({ ok: false, error: "Invalid request id" });
  }

  const operation = message.request?.op;
  if (operation !== "catalog" && operation !== "readVerdict") {
    return Promise.resolve({ ok: false, error: "Unsupported operation" });
  }

  const session = reviewSessions.get(sender.tab?.id);
  if (!session) {
    return Promise.resolve({ ok: false, error: "Review session not ready" });
  }
  return session.then((lease) => {
    if (!lease) return { ok: false, error: "Review session not ready" };
    if (operation === "catalog") return requestNative({ op: "catalog" });
    return requestNative({ op: "readVerdict", lease });
  });
});
