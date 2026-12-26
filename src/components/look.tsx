"use client";
import { useEffect, useState } from "react";
import { Icon } from "./ui";

/** Before and after with a slider. Both images fill the same frame, so they line up. */
export function BeforeAfter({ before, after, alt }: { before: string | null; after: string; alt: string }) {
  const [at, setAt] = useState(0);
  return (
    <div>
      <div className="relative overflow-hidden rounded-3xl bg-wash">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={after} alt={alt} className="block max-h-[62dvh] w-full object-cover object-top" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {before && at > 0 && <><img src={before} alt="" className="absolute inset-0 h-full w-full object-cover object-top" style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }} /><span className="absolute inset-y-0 w-0.5 bg-white" style={{ left: `${at}%` }} /></>}
      </div>
      {before && <label className="mt-2 flex items-center gap-3 text-[.95rem] text-muted">Before<input type="range" min={0} max={100} value={at} onChange={(e) => setAt(Number(e.target.value))} aria-label="Show more of the photo before" className="w-full accent-[#660000]" /></label>}
    </div>
  );
}
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Drag anywhere on the picture to compare it with the photo before. A new look wipes in from the photo. */
export function Compare({ before, after, alt, reveal, children }: { before: string | null; after: string; alt: string; reveal?: boolean; children?: React.ReactNode }) {
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (!reveal || !before || calm()) return;
    let f = 0; const t0 = performance.now();
    const step = (t: number) => { const k = Math.min(1, Math.max(0, (t - t0 - 250) / 1300)); setAt(100 * (1 - k) ** 3); if (k < 1) f = requestAnimationFrame(step); };
    f = requestAnimationFrame(step); return () => cancelAnimationFrame(f);
  }, [reveal, before]);
  return (
    <div className="relative overflow-hidden rounded-[2rem] bg-blush shadow-lift has-focus-visible:outline-2 has-focus-visible:outline-offset-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={after} alt={alt} className="block w-full" />
      {before && <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={before} alt="" className="absolute inset-0 h-full w-full object-cover object-top" style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }} />
        <span className="pointer-events-none absolute inset-y-0 w-0.5 bg-white" style={{ left: `${at}%`, opacity: at ? 1 : 0 }} />
        <span aria-hidden className="pointer-events-none absolute top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white text-brand shadow-lg" style={{ left: `clamp(.6rem, calc(${at}% - 1.375rem), calc(100% - 3.35rem))` }}><Icon name="swap" size={20} className="rotate-90" /></span>
        <input type="range" min={0} max={100} value={at} onChange={(e) => setAt(Number(e.target.value))} aria-label="Show more of the photo before" className="absolute inset-0 h-full w-full cursor-ew-resize touch-pan-y opacity-0" />
      </>}
      {children}
    </div>
  );
}
async function asFile(l: { image_url: string; title: string }) {
  const b = await (await fetch(l.image_url)).blob();
  return new File([b], `${l.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60) || "look"}.jpg`, { type: "image/jpeg" });
}
/** Shares the picture itself, so no public link to it ever exists. Saves it where sharing files is not supported. */
export async function shareLook(l: { image_url: string; title: string }, save = false) {
  await saveFile(await asFile(l), save);
}
export async function saveFile(file: File, save = false) {
  if (!save && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }).catch(() => {}); return; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
