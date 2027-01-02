"use client";
import { useEffect, useState } from "react";
import { BrandBanner } from "./brand";

/** A brand sees its own name and photos at the top of the Shop before joining. The photos never leave the browser. */
export function BrandPreview({ samples }: { samples: string[] }) {
  const [name, setName] = useState(""), [own, setOwn] = useState<string[]>([]);
  useEffect(() => () => own.forEach((u) => URL.revokeObjectURL(u)), [own]);
  return (
    <div className="rounded-[2.25rem] bg-white p-4 shadow-lift md:p-6">
      <div inert><BrandBanner s={{ slug: "you", name: name.trim() || "Your brand", about: "New on Mahukaa. Try it on your own photo.", isNew: true, count: 0, from: null, kinds: [], images: own.length ? own : samples }} /></div>
      <div className="mt-5 grid items-end gap-3 sm:grid-cols-[1fr_auto]">
        <label className="field">Type your brand name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className="input" placeholder="Your brand" autoComplete="off" /></label>
        <label className="btn btn-quiet has-focus-visible:outline-2">{own.length ? "Change photos" : "Add your photos"}<input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { const f = [...(e.target.files ?? [])].filter((x) => x.type.startsWith("image/")).slice(0, 3); if (f.length) setOwn(f.map((x) => URL.createObjectURL(x))); e.target.value = ""; }} /></label>
      </div>
      <p className="mt-3 text-sm text-muted">This is only a preview. Your photos stay on your device.</p>
    </div>
  );
}
