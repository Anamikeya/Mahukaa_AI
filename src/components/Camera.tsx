"use client";
import { useEffect, useRef, useState } from "react";
import { BONES, poseHint, type Hint } from "@/lib/pose";
import { Alert, Icon } from "./ui";
import { poseFinder } from "./vision";

const SHAPE = 3 / 4, HOLD = 900, COUNT = 3000;
/** Browsers only allow live video on secure pages. Elsewhere the phone's own camera app is used. */
export const canFilm = () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
/** The 3:4 middle of the video, which is what the shopper sees and what is kept. */
const crop = (v: HTMLVideoElement) => { const w = v.videoWidth, h = v.videoHeight, cw = Math.min(w, h * SHAPE), ch = cw / SHAPE; return { x: (w - cw) / 2, y: (h - ch) / 2, w: cw, h: ch }; };

/** A camera that watches the pose, says what to change, and takes the photo by itself so no one has to touch the phone. */
export function Camera({ onPhoto, onClose }: { onPhoto: (f: File) => void; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null), video = useRef<HTMLVideoElement>(null), lines = useRef<HTMLCanvasElement>(null), snap = useRef(() => {});
  const [side, setSide] = useState<"user" | "environment">("user"), [hint, setHint] = useState<Hint>({ text: "Starting the camera…", ready: false }), [count, setCount] = useState(0);
  const [error, setError] = useState(""), [coach, setCoach] = useState(true), [voice, setVoice] = useState(true), [shot, setShot] = useState<{ file: File; url: string } | null>(null);
  const loud = useRef(true), taken = !!shot;
  useEffect(() => { loud.current = voice; if (!voice) speechSynthesis?.cancel(); }, [voice]);
  useEffect(() => { const d = box.current; if (!d?.open) d?.showModal(); return () => { window.speechSynthesis?.cancel(); }; }, []);
  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url); }, [shot]);

  useEffect(() => {
    if (taken) return;
    let live = true, frame = 0, stream: MediaStream | null = null, finder: Awaited<ReturnType<typeof poseFinder>> | null = null;
    let last = 0, good = 0, told = "", since = 0, shown = "", number = 0, light = 128, lit = 0;
    const say = (t: string) => { if (loud.current && window.speechSynthesis) { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(t)); } };
    const tiny = document.createElement("canvas"); tiny.width = tiny.height = 16; const probe = tiny.getContext("2d", { willReadFrequently: true })!;
    snap.current = () => {
      const v = video.current; if (!v?.videoWidth || !live) return;
      const c = crop(v), k = Math.min(1, 1280 / c.h), out = document.createElement("canvas"); out.width = Math.round(c.w * k); out.height = Math.round(c.h * k);
      out.getContext("2d")!.drawImage(v, c.x, c.y, c.w, c.h, 0, 0, out.width, out.height);
      out.toBlob((b) => { if (b && live) { setCount(0); setShot({ file: new File([b], "camera.jpg", { type: "image/jpeg" }), url: URL.createObjectURL(b) }); } }, "image/jpeg", 0.92);
    };
    const look = (now: number) => {
      if (!live) return;
      frame = requestAnimationFrame(look);
      const v = video.current, cv = lines.current;
      if (!finder || !v?.videoWidth || !cv || now - last < 70) return;
      last = now;
      const c = crop(v), raw = finder.detectForVideo(v, now).landmarks[0];
      const at = raw?.map((p) => ({ x: (p.x * v.videoWidth - c.x) / c.w, y: (p.y * v.videoHeight - c.y) / c.h, visibility: p.visibility }));
      if (now - lit > 1000) { lit = now; probe.drawImage(v, c.x, c.y, c.w, c.h, 0, 0, 16, 16); const d = probe.getImageData(0, 0, 16, 16).data; light = 0; for (let i = 0; i < d.length; i += 4) light += (d[i] + d[i + 1] + d[i + 2]) / 768; }
      const h = poseHint(at, SHAPE, light), g = cv.getContext("2d")!;
      g.clearRect(0, 0, cv.width, cv.height);
      if (at) {
        g.strokeStyle = g.fillStyle = h.ready ? "#7ee2a0" : "#f1ddd3"; g.lineWidth = 5; g.lineCap = "round";
        for (const [a, b] of BONES) if ((at[a].visibility ?? 1) > 0.5 && (at[b].visibility ?? 1) > 0.5) { g.beginPath(); g.moveTo(at[a].x * cv.width, at[a].y * cv.height); g.lineTo(at[b].x * cv.width, at[b].y * cv.height); g.stroke(); }
        for (const i of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) if ((at[i].visibility ?? 1) > 0.5) { g.beginPath(); g.arc(at[i].x * cv.width, at[i].y * cv.height, 7, 0, 7); g.fill(); }
      }
      if (h.text !== shown) { shown = h.text; since = now; setHint(h); }
      if (h.text !== told && now - since > 700) { told = h.text; say(h.text); }
      if (!h.ready) good = 0; else good ||= now;
      const left = good && now - good > HOLD ? Math.ceil((COUNT - (now - good - HOLD)) / 1000) : 0;
      if (left !== number) { number = left; setCount(Math.max(0, left)); if (left > 0) say(String(left)); }
      if (good && now - good > HOLD + COUNT) { good = 0; cancelAnimationFrame(frame); snap.current(); }
    };
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: side, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        if (!live) { stream.getTracks().forEach((t) => t.stop()); return; }
        const v = video.current!; v.srcObject = stream; await v.play().catch(() => {});
        setError("");
      } catch (e) {
        if (live) setError((e as Error).name === "NotAllowedError" ? "The camera is blocked. Allow it in your browser’s settings for this site, or choose a photo instead." : "We could not find a camera. You can choose a photo instead.");
        return;
      }
      try { setHint({ text: "Getting your coach ready…", ready: false }); finder = await poseFinder(); if (!live) { finder.close(); return; } frame = requestAnimationFrame(look); }
      catch (e) { console.error("pose", e); if (live) { setCoach(false); setHint({ text: "Stand back so your whole body shows", ready: false }); } }
    })();
    return () => { live = false; cancelAnimationFrame(frame); stream?.getTracks().forEach((t) => t.stop()); finder?.close(); };
  }, [side, taken]);

  const flip = side === "user" ? "-scale-x-100" : "";
  return (
    <dialog ref={box} aria-label="Take your photo" onClose={onClose} className="m-0 h-dvh max-h-none w-screen max-w-none bg-night text-white">
      <div className="mx-auto flex h-full max-w-xl flex-col items-center gap-3 p-4">
        <header className="flex w-full items-center justify-between"><button className="round" onClick={onClose} aria-label="Close the camera"><Icon name="back" /></button><p className="display text-lg font-semibold">{shot ? "Happy with this?" : "Take your photo"}</p>
          {shot ? <span className="w-11" /> : <button className="round" onClick={() => setSide(side === "user" ? "environment" : "user")} aria-label="Switch camera"><Icon name="swap" /></button>}</header>
        <div className="grid min-h-0 w-full flex-1 place-items-center [container-type:size]">
          <div className={`relative aspect-[3/4] w-[min(100cqw,75cqh)] overflow-hidden rounded-[2rem] ring-4 transition-colors ${hint.ready && !shot ? "ring-[#7ee2a0]" : "ring-white/15"}`}>
            {shot
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={shot.url} alt="Your new photo" className="h-full w-full object-cover" />
              : <><video ref={video} playsInline muted className={`h-full w-full object-cover ${flip}`} /><canvas ref={lines} width={600} height={800} className={`absolute inset-0 h-full w-full ${flip}`} />
                {!error && <p role="status" className="glass absolute inset-x-6 top-5 px-4 py-3 text-center text-lg font-medium">{hint.text}</p>}
                {count > 0 && <p key={count} aria-hidden className="pop display absolute inset-0 grid place-content-center text-[9rem] font-bold drop-shadow-lg">{count}</p>}</>}
          </div>
        </div>
        <Alert>{error}</Alert>
        {shot ? <div className="grid w-full grid-cols-2 gap-3"><button className="cta" onClick={() => setShot(null)}>Take another</button><button className="cta cta-main" onClick={() => onPhoto(shot.file)}><Icon name="check" />Use this photo</button></div>
          : <><div className="flex w-full items-center justify-center gap-6"><button className="min-h-11 w-24 text-sm underline underline-offset-3" aria-pressed={voice} onClick={() => setVoice(!voice)}>{voice ? "Voice on" : "Voice off"}</button><button aria-label="Take the photo now" disabled={!!error} onClick={() => snap.current()} className="h-18 w-18 rounded-full border-4 border-white bg-brand ring-4 ring-white/20 transition active:scale-90 disabled:opacity-40" /><span className="w-24" /></div>
            <p className="text-center text-sm text-white/75">{coach ? "Prop your phone up and step back. It takes the photo by itself." : "Press the button when you are ready."} Nothing is sent until you use a photo.</p></>}
      </div>
    </dialog>
  );
}
