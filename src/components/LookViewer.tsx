"use client";
import { useState } from "react";
import { api, message } from "./client";
import { Alert, Dialog } from "./ui";

export type SavedLook = { id: string; image_url: string; saved: boolean; title: string; brand: string; garment: string; buy: boolean };

/** Before and after with a slider. Both images fill the same frame, so they line up. */
export function BeforeAfter({ before, after, alt }: { before: string | null; after: string; alt: string }) {
  const [at, setAt] = useState(0);
  return (
    <div>
      <div className="relative overflow-hidden rounded-xl bg-wash">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={after} alt={alt} className="block max-h-[62dvh] w-full object-cover object-top" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {before && at > 0 && <><img src={before} alt="" className="absolute inset-0 h-full w-full object-cover object-top" style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }} /><span className="absolute inset-y-0 w-0.5 bg-white" style={{ left: `${at}%` }} /></>}
      </div>
      {before && <label className="mt-2 flex items-center gap-3 text-[.95rem] text-muted">Before<input type="range" min={0} max={100} value={at} onChange={(e) => setAt(Number(e.target.value))} aria-label="Show more of the photo before" className="w-full accent-[#660000]" /></label>}
    </div>
  );
}
async function asFile(l: { image_url: string; title: string }) {
  const b = await (await fetch(l.image_url)).blob();
  return new File([b], `${l.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60) || "look"}.jpg`, { type: "image/jpeg" });
}
/** Shares the picture itself, so no public link to it ever exists. Saves it where sharing files is not supported. */
export async function shareLook(l: { image_url: string; title: string }, save = false) {
  const file = await asFile(l);
  if (!save && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }).catch(() => {}); return; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export function LookViewer({ look, photo, onClose, onChange, onAdd }: { look: SavedLook; photo: string | null; onClose: () => void; onChange: (l: SavedLook | null, id: string) => void; onAdd: (l: SavedLook) => void }) {
  const [error, setError] = useState("");
  const run = (f: () => Promise<void>) => () => { setError(""); f().catch((e) => setError(message(e))); };
  return (
    <Dialog open onClose={onClose} label={look.title}>
      <h2 className="mb-3 text-2xl">{look.title}</h2>
      <BeforeAfter before={photo} after={look.image_url} alt={`AI preview of you wearing ${look.title}`} />
      <div className="mt-4 grid grid-cols-2 gap-2">
        {look.buy && <a className="btn col-span-2" href={`/go/${look.garment}`} target="_blank" rel="noopener">Buy from {look.brand}</a>}
        <button className="btn btn-quiet" aria-pressed={look.saved} onClick={run(async () => { await api(`/api/looks/${look.id}`, { method: "PATCH", json: { saved: !look.saved } }); onChange({ ...look, saved: !look.saved }, look.id); })}>{look.saved ? "♥ Favourite" : "♡ Favourite"}</button>
        <button className="btn btn-quiet" onClick={() => onAdd(look)}>Add a piece</button>
        <button className="btn btn-quiet" onClick={run(() => shareLook(look))}>Share</button>
        <button className="btn btn-quiet" onClick={run(() => shareLook(look, true))}>Download</button>
      </div>
      <Alert>{error}</Alert>
      <p className="mt-3 text-[.95rem] text-muted">AI preview. Real fit and colour can differ. <button className="underline underline-offset-3" onClick={run(async () => { if (!confirm("Delete this look for good?")) return; await api(`/api/looks/${look.id}`, { method: "DELETE" }); onChange(null, look.id); })}>Delete look</button></p>
    </Dialog>
  );
}
