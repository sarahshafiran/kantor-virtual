"use client";
// "Open on iPad": scan a QR code with the iPad's camera to open this office there (iPad mode, see scripts/ipad.mjs).
import { useEffect, useState } from "react";
import type { IpadView } from "./api/ipad/route";
import { Px } from "./pixel-icon";

export default function Ipad({ onClose }: { onClose: () => void }) {
  const [view, setView] = useState<IpadView | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/ipad").then(r => r.json()).then(setView).catch(e => setErr(String(e instanceof Error ? e.message : e)));
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [onClose]);

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="modal ipad" role="dialog" aria-modal="true" aria-label="Open on iPad">
        <h2><Px name="tablet" /> Open on iPad</h2>
        {err && <div className="note bad">{err}</div>}
        {!view && !err && <div className="loading"><span className="spinner" /> Loading…</div>}

        {view && !view.on && <>
          <p className="desc">Right now the office only opens on this laptop. To use it on an iPad too:</p>
          <ol className="ipad-steps">
            <li>Close the office window (the one that opened with <b>Buka Kantor</b>).</li>
            <li>Double-click <b>Buka Kantor untuk iPad</b> in the same folder instead.</li>
            <li>Come back here: you&apos;ll see a QR code to scan with the iPad.</li>
          </ol>
          <p className="hint">The laptop keeps doing the work, so it has to stay on and awake while you use the office on the iPad.</p>
        </>}

        {view?.on && <>
          {!view.links.length && <div className="note bad">This laptop isn&apos;t on a network right now. Connect it to Wi-Fi and open this again.</div>}
          <div className="ipad-qrs">
            {view.links.map(l => (
              <figure key={l.url} className="ipad-qr">
                <div className="qr" dangerouslySetInnerHTML={{ __html: l.qr }} />
                <figcaption><b>{l.label}</b><small>{l.hint}</small><code>{l.url.replace(/\/\?kunci=.*$/, "")}</code></figcaption>
              </figure>
            ))}
          </div>
          <ol className="ipad-steps">
            <li>Point the iPad&apos;s camera at the QR code and tap the link that appears.</li>
            <li>In Safari tap <b>Share</b> → <b>Add to Home Screen</b>. The office now has its own icon and opens full screen.</li>
            <li>Typing the address instead? The iPad asks once for the access key: <code className="ipad-key">{view.key}</code></li>
          </ol>
          <p className="hint">Keep this laptop on and awake, and the office window open. Anyone with the key on the same network can open your office, so only share it with your team.</p>
        </>}

        <div className="row"><button className="btn" onClick={onClose}>Close</button></div>
      </div>
    </>
  );
}
