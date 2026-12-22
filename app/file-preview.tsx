"use client";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Px, PxSpan, rehypePx, type PxName } from "./pixel-icon";

type F = { id: string; name: string; url: string };
type Kind = "image" | "pdf" | "html" | "table" | "doc" | "text" | "slides" | "word" | "sheet" | "other";

const ext = (n: string) => n.toLowerCase().split(".").pop() ?? "";
export function kindOf(name: string): Kind {
  const e = ext(name);
  if (["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(e)) return "image";
  if (e === "pdf") return "pdf";
  if (["html", "htm"].includes(e)) return "html";
  if (["csv", "tsv"].includes(e)) return "table";
  if (["md", "markdown"].includes(e)) return "doc";
  if (["txt", "json", "log", "yaml", "yml"].includes(e)) return "text";
  if (e === "pptx") return "slides";
  if (e === "docx") return "word";
  if (e === "xlsx") return "sheet";
  return "other";
}
export const ICON: Record<Kind, PxName> = { image: "image", pdf: "pdf", html: "web", table: "chart", doc: "file", text: "file", slides: "board", word: "file", sheet: "chart", other: "clip" };
const LABEL: Record<Kind, string> = { image: "Image", pdf: "PDF", html: "Web page", table: "Table", doc: "Document", text: "Text", slides: "PowerPoint", word: "Word", sheet: "Excel", other: "File" };
const OFFICE: Kind[] = ["slides", "word", "sheet"];

function parseTable(text: string, sep: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; continue; }
    if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}

function Body({ f, kind, tall }: { f: F; kind: Kind; tall?: boolean }) {
  const [text, setText] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const office = OFFICE.includes(kind);
  const needsText = kind === "html" || kind === "table" || kind === "doc" || kind === "text" || office;
  useEffect(() => {
    if (!needsText) return;
    fetch(office ? `${f.url}&mode=office&name=${encodeURIComponent(f.name)}` : `${f.url}&mode=text`).then(async r => { if (!r.ok) throw new Error(await r.text()); return r.text(); }).then(setText).catch(e => setErr(String(e.message ?? e)));
  }, [f.url, f.name, needsText, office]);
  const h = tall ? "75vh" : 360;
  if (kind === "image") return <img src={f.url} alt={f.name} className="pv-img" />;
  if (kind === "pdf") return <iframe title={f.name} src={f.url} className="pv-frame" style={{ height: h }} />;
  if (err) return <p className="desc">Preview unavailable ({err.slice(0, 80)}). Download the file to open it.</p>;
  if (needsText && text === null) return <div className="loading"><span className="spinner sm" /> Loading preview…</div>;
  // Office files come back as a static page; the empty sandbox blocks scripts, forms and links.
  if (office) return <iframe title={f.name} srcDoc={text!} sandbox="" className="pv-frame" style={{ height: tall ? "78vh" : kind === "slides" ? 460 : h, background: "#eceaf0" }} />;
  if (kind === "html") return <iframe title={f.name} srcDoc={text!} sandbox="allow-scripts" className="pv-frame" style={{ height: h, background: "#fff" }} />;
  if (kind === "table") {
    const rows = parseTable(text!, ext(f.name) === "tsv" ? "\t" : ",");
    const [head, ...rest] = rows;
    return (
      <div className="pv-table" style={{ maxHeight: h }}>
        <table><thead><tr>{head?.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
          <tbody>{rest.slice(0, 300).map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table>
        {rest.length > 300 && <p className="desc">Showing 300 of {rest.length} rows.</p>}
      </div>
    );
  }
  if (kind === "doc") return <div className="md pv-doc" style={{ maxHeight: h }}><ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypePx]} components={{ span: PxSpan }}>{text!}</ReactMarkdown></div>;
  if (kind === "text") return <pre className="pv-text" style={{ maxHeight: h }}>{text}</pre>;
  return <p className="desc">This file can't be previewed here. Download it to open.</p>;
}

const APP: Partial<Record<Kind, string>> = { slides: "PowerPoint", word: "Word", sheet: "Excel" };
const LOCAL = /^\/api\/file\/([^/?]+)\?ws=([^&]+)/;

/** Opens the attachment's OneDrive copy in the Mac's own app. Only on the laptop itself: elsewhere it would open on the wrong screen. */
function OpenOnMac({ f, kind }: { f: F; kind: Kind }) {
  const [here, setHere] = useState(false);
  const [state, setState] = useState<"" | "busy" | "done">("");
  const [err, setErr] = useState("");
  useEffect(() => { setHere(["127.0.0.1", "localhost"].includes(location.hostname)); }, []);
  const at = LOCAL.exec(f.url);
  if (!here || !at || kind === "html" || kind === "other") return null;
  const open = async () => {
    setState("busy"); setErr("");
    try {
      const r = await fetch("/api/files", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "open-attachment", id: at[1], ws: at[2] }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error);
      setState("done"); setTimeout(() => setState(""), 4000);
    } catch (e) { setState(""); setErr(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <>
      <button type="button" className="btn sm" onClick={open} disabled={state === "busy"} title="Opens the copy in OneDrive, so your edits are saved there">
        {state === "busy" ? <><span className="spinner sm" /> Opening…</> : state === "done" ? "Opened" : `Open in ${APP[kind] ?? "app"}`}
      </button>
      {err && <span className="pv-err" role="alert">{err}</span>}
    </>
  );
}

type Nav = { i: number; n: number; go: (step: number) => void };

/** Swipe (touch) or a sideways trackpad scroll moves to the previous/next file. */
function useSlide(nav?: Nav) {
  const x0 = useRef<number | null>(null);
  const wheelAt = useRef(0);
  if (!nav || nav.n < 2) return {};
  return {
    onTouchStart: (e: React.TouchEvent) => { x0.current = e.touches[0].clientX; },
    onTouchEnd: (e: React.TouchEvent) => {
      if (x0.current === null) return;
      const dx = e.changedTouches[0].clientX - x0.current; x0.current = null;
      if (Math.abs(dx) > 50) nav.go(dx < 0 ? 1 : -1);
    },
    onWheel: (e: React.WheelEvent) => {
      if (Math.abs(e.deltaX) < 30 || Math.abs(e.deltaX) < Math.abs(e.deltaY) * 2) return;
      const now = Date.now(); if (now - wheelAt.current < 600) return;
      wheelAt.current = now; nav.go(e.deltaX > 0 ? 1 : -1);
    },
  };
}

function Arrows({ nav }: { nav?: Nav }) {
  if (!nav || nav.n < 2) return null;
  return (
    <span className="pv-nav">
      <button type="button" className="btn sm" onClick={() => nav.go(-1)} disabled={nav.i === 0} aria-label="Previous file">‹</button>
      <span className="pv-count" aria-live="polite">{nav.i + 1} / {nav.n}</span>
      <button type="button" className="btn sm" onClick={() => nav.go(1)} disabled={nav.i === nav.n - 1} aria-label="Next file">›</button>
    </span>
  );
}

/** Several attachments in one card: slide left/right (buttons, arrow keys in full view, swipe) instead of opening each one. */
export function FileCarousel({ files, index, onIndex }: { files: F[]; index?: number; onIndex?: (i: number) => void }) {
  const [own, setOwn] = useState(0);
  const i = Math.min(Math.max(index ?? own, 0), files.length - 1);
  const go = (step: number) => { const n = Math.min(Math.max(i + step, 0), files.length - 1); setOwn(n); onIndex?.(n); };
  if (!files.length) return null;
  if (files.length === 1) return <FilePreview f={files[0]} />;
  return <FilePreview f={files[i]} nav={{ i, n: files.length, go }} />;
}

/** Kartu lampiran dengan pratinjau seperti di Claude: halaman web, tabel, dokumen, gambar, PDF. */
export default function FilePreview({ f, startOpen, nav }: { f: F; startOpen?: boolean; nav?: Nav }) {
  const kind = kindOf(f.name);
  const [open, setOpen] = useState(startOpen ?? (kind === "image" || kind === "html" || kind === "table" || kind === "doc" || OFFICE.includes(kind)));
  const [full, setFull] = useState(false);
  const slide = useSlide(nav);
  useEffect(() => {
    if (!full || !nav || nav.n < 2) return;
    const k = (e: KeyboardEvent) => { if (e.key === "ArrowLeft") nav.go(-1); if (e.key === "ArrowRight") nav.go(1); };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [full, nav]);
  return (
    <div className="pv">
      <div className="pv-head">
        <span className="pv-name"><Px name={ICON[kind]} /> {f.name} <small>{LABEL[kind]}</small></span>
        <span className="pv-actions">
          <Arrows nav={nav} />
          {kind !== "other" && <button className="btn sm" onClick={() => setOpen(!open)}>{open ? "Hide" : "View"}</button>}
          {kind !== "other" && <button className="btn sm" onClick={() => setFull(true)}>⤢ Expand</button>}
          <OpenOnMac key={f.id} f={f} kind={kind} />
          <a className="btn sm" href={f.url} download={f.name}>Download</a>
        </span>
      </div>
      {open && <div className="pv-body" {...slide}><Body key={f.url} f={f} kind={kind} /></div>}
      {full && (
        <>
          <div className="scrim" style={{ zIndex: 40 }} onClick={() => setFull(false)} />
          <div className="modal pv-modal" role="dialog" aria-modal="true" aria-label={f.name} style={{ zIndex: 41 }}>
            <div className="pv-head"><b><Px name={ICON[kind]} /> {f.name}</b><span className="pv-actions"><Arrows nav={nav} /><OpenOnMac key={f.id} f={f} kind={kind} /><button className="x" onClick={() => setFull(false)} aria-label="Close"><Px name="close" size="1em" /></button></span></div>
            <div className="pv-slide" {...slide}><Body key={f.url} f={f} kind={kind} tall /></div>
          </div>
        </>
      )}
    </div>
  );
}
