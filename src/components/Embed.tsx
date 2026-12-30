"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, follow, message, PHOTO_TYPES, shrink, type Look } from "./client";
import { BeforeAfter, shareLook } from "./look";
import { Alert, CancelTry, holdFor, type Hold } from "./ui";

type Session = { token: string; brand: string; garment: { id: string; title: string; image: string } };
const tell = (type: string) => { if (window.parent !== window) window.parent.postMessage({ type: `mahukaa:${type}` }, "*"); }; // carries no personal data

/** What shoppers see inside a brand's own site. The photo stays in this window's memory between products. */
export function Embed({ apiKey, demo }: { apiKey: string; demo: boolean }) {
  const [s, setS] = useState<Session | null>(null), [file, setFile] = useState<{ file: File; url: string } | null>(null), [consent, setConsent] = useState(false);
  const [look, setLook] = useState<Look | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(""), [closed, setClosed] = useState(""), [hold, setHold] = useState<Hold | null>(null);
  const token = useRef(""), turn = useRef(0), alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    const onMessage = async (e: MessageEvent) => {
      if (e.source !== window.parent || e.data?.type !== "mahukaa:open" || typeof e.data.sku !== "string") return;
      const n = ++turn.current; setLook(null); setError(""); setBusy(false); setClosed("");
      try {
        const next = await api<Session>("/api/widget/session", { json: { key: apiKey, sku: e.data.sku } });
        if (n !== turn.current) return;
        token.current ||= next.token; setS(next);
      } catch (x) { if (n === turn.current) { setS(null); setClosed(message(x)); } }
    };
    addEventListener("message", onMessage); tell("ready");
    return () => { alive.current = false; removeEventListener("message", onMessage); };
  }, [apiKey]);

  const go = useCallback(async (f: File) => {
    if (!s) return;
    const n = turn.current; setBusy(true); setError(""); setLook(null);
    try {
      const fd = new FormData(); fd.set("photo", f); fd.set("garment", s.garment.id); fd.set("consent", "yes");
      const t = await api<Look & { cancel_ms: number }>("/api/widget/tryons", { form: fd, token: token.current });
      if (n === turn.current) setHold(holdFor(`/api/widget/tryons/${t.id}`, t.cancel_ms, token.current));
      const l = await follow(() => api<Look>(`/api/widget/tryons/${t.id}`, { token: token.current }), () => alive.current && n === turn.current);
      if (!l || n !== turn.current) return;
      if (l.status === "failed") setError(l.error ?? "Please try another photo."); else { setLook(l); tell("result"); }
    } catch (x) { if (n === turn.current) { if (x instanceof ApiError && x.status === 401) token.current = ""; setError(message(x)); } }
    if (n === turn.current) setBusy(false);
  }, [s]);
  const pick = async (f?: File) => { if (!f) return; const small = await shrink(f); if (file) URL.revokeObjectURL(file.url); setFile({ file: small, url: URL.createObjectURL(small) }); setLook(null); setError(""); };

  return (
    <main className="flex min-h-dvh flex-col gap-4 p-5">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0"><h1 className="text-2xl">{s ? s.garment.title : "Try it on"}</h1>{s && <p className="text-muted">{s.brand}</p>}</div>
        <button onClick={() => tell("close")} aria-label="Close" className="-mr-2 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-2xl hover:bg-wash">×</button>
      </header>
      {closed ? <p role="alert" className="my-auto text-center text-lg">{closed}</p> : !s ? <p className="my-auto text-center text-muted">Opening…</p> : look ? <>
        <BeforeAfter before={file?.url ?? null} after={look.image_url!} alt={`AI preview of you wearing ${s.garment.title}`} />
        <button className="btn" onClick={() => tell("choose")}>I want this</button>
        <div className="grid grid-cols-2 gap-2"><button className="btn btn-quiet" onClick={() => void shareLook({ image_url: look.image_url!, title: s.garment.title })}>Share</button><button className="btn btn-quiet" onClick={() => setLook(null)}>Change photo</button></div>
        <p className="text-[.95rem] text-muted">AI preview. Real fit and colour can differ. This image is deleted after 7 days. <button className="underline underline-offset-3" onClick={async () => { await api(`/api/widget/tryons/${look.id}`, { method: "DELETE", token: token.current }).catch(() => {}); setLook(null); }}>Delete now</button></p>
      </> : <>
        <div className="grid grid-cols-2 gap-3">
          <label className={`grid aspect-[3/4] place-items-center overflow-hidden rounded-xl text-center font-medium text-brand has-focus-visible:outline-2 ${file ? "bg-wash" : "border-2 border-dashed border-brand/50 p-3"} ${busy ? "animate-pulse" : ""}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {file ? <img src={file.url} alt="Your photo. Press to change it" className="h-full w-full object-cover object-top" /> : "Add your photo"}
            <input type="file" accept={PHOTO_TYPES} className="sr-only" disabled={busy} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={s.garment.image} alt={s.garment.title} className="aspect-[3/4] w-full rounded-xl object-cover object-top" />
        </div>
        <p className="text-muted">Stand facing the camera, alone, in good light, with your whole body in view.</p>
        <label className="flex gap-3 text-[.95rem] leading-snug"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#660000]" /><span>This is me, I am 18 or older, and I agree to my photo being sent to Google Gemini to make this image. My photo is not kept. <a href="/privacy" target="_blank" className="link">Privacy</a></span></label>
        <Alert>{error}</Alert>
        {busy && <CancelTry hold={hold} onError={setError} />}
        <button className="btn mt-auto" disabled={!file || !consent || busy} onClick={() => file && void go(file.file)}>{busy ? "Dressing you, about 20 seconds…" : "Try it on"}</button>
        {demo && <p className="text-center text-[.95rem] text-muted">Demo mode: the look is a placeholder.</p>}
      </>}
      <p className="text-center text-[.9rem] text-muted">Powered by Mahukaa AI</p>
    </main>
  );
}
