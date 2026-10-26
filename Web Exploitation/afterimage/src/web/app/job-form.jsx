"use client";

import { useState, useTransition } from "react";
import { inspectPacket, previewJob } from "./actions";

export default function JobForm() {
  const [caption, setCaption] = useState("Team photo");
  const [preset, setPreset] = useState("contact");
  const [receipt, setReceipt] = useState(null);
  const [packetText, setPacketText] = useState(
    '{"caption":{"text":"Team photo"},"renderer":{"preset":"contact"}}',
  );
  const [inspection, setInspection] = useState(null);
  const [pending, startTransition] = useTransition();

  function submit(event) {
    event.preventDefault();
    const packet = {
      caption: { text: caption },
      renderer: { preset },
    };
    startTransition(async () => {
      setReceipt(await previewJob(packet));
    });
  }

  function inspect(event) {
    event.preventDefault();
    let packet;
    try {
      packet = JSON.parse(packetText);
    } catch {
      setInspection({ error: "Enter valid JSON." });
      return;
    }
    startTransition(async () => {
      setInspection(await inspectPacket(packet));
    });
  }

  return (
    <>
      <form onSubmit={submit} className="job-form">
        <div className="form-grid">
          <label className="field" htmlFor="caption">
            <span>Caption</span>
            <input
              id="caption"
              name="caption"
              value={caption}
              maxLength={48}
              onChange={(event) => setCaption(event.target.value)}
              required
            />
          </label>

          <label className="field" htmlFor="preset">
            <span>Print style</span>
            <select id="preset" value={preset} onChange={(event) => setPreset(event.target.value)}>
              <option value="contact">Standard print</option>
              <option value="edge">With border</option>
            </select>
          </label>
        </div>
        <figure className="photo-preview">
          <img
            src="/team-photo.jpg"
            alt="Black-and-white portrait of a newspaper staff, 1917"
          />
          <figcaption>
            <span>Sample photo</span>
            <strong>{caption || "No caption"}</strong>
          </figcaption>
        </figure>
        <div className="form-bottom">
          <button type="submit" disabled={pending}>
            {pending ? "Working..." : "Create preview"}
          </button>
        </div>
      </form>

      <details className="packet-tool">
        <summary>Request details</summary>
        <form onSubmit={inspect}>
          <label htmlFor="packet">Request (JSON)</label>
          <textarea
            id="packet"
            value={packetText}
            onChange={(event) => setPacketText(event.target.value)}
            rows={4}
          />
          <button type="submit" disabled={pending}>
            Show details
          </button>
        </form>
        {inspection && <pre>{JSON.stringify(inspection, null, 2)}</pre>}
      </details>

      {receipt && (
        <section className={`receipt ${receipt.phase === "error" ? "receipt-error" : ""}`} aria-live="polite">
          <div className="receipt-heading">
            <h2>{receipt.title}</h2>
            <span className={`badge ${receipt.phase}`}>{receipt.phase}</span>
          </div>
          {receipt.message && <p className="receipt-message">{receipt.message}</p>}
          {receipt.phase === "complete" && !receipt.hasLookup && (
            <div className={`print-preview print-preview-${receipt.preset}`}>
              <div className="print-preview-heading">PRINT PREVIEW</div>
              <figure className="print-output">
                <img src="/team-photo.jpg" alt={`Print preview: ${receipt.caption}`} />
                <figcaption>
                  <span>{receipt.preset === "contact" ? "STANDARD PRINT" : "WITH BORDER"}</span>
                  <strong>{receipt.caption}</strong>
                </figcaption>
              </figure>
            </div>
          )}
          {receipt.jobId && <p className="job-id">JOB <code>{receipt.jobId}</code></p>}
          {receipt.token && (
            <p className="job-id">
              TOKEN <code>{receipt.token}</code>
            </p>
          )}
          {receipt.output !== undefined && (
            <div className="diagnostic">
              <div className="diagnostic-title">JOB LOG</div>
              <pre>{receipt.output}</pre>
            </div>
          )}
        </section>
      )}
    </>
  );
}
