"use client";
import { useState } from "react";
import { api, message } from "./client";
import { shareLook } from "./look";
import type { SavedLook } from "./shop";
import { Alert, Dialog, Icon } from "./ui";

const TONES = [["fun", "Fun"], ["elegant", "Elegant"], ["festive", "Festive"], ["minimal", "Simple"]] as const;
export async function copy(text: string) { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } }

/** Everything for showing a look to friends: a post written by AI, a link the shopper can switch off, and the picture itself. */
export function ShareSheet({ look, open, onClose, onLink }: { look: SavedLook; open: boolean; onClose: () => void; onLink: (url: string | null) => void }) {
  const [tone, setTone] = useState<(typeof TONES)[number][0]>("fun"), [text, setText] = useState(""), [busy, setBusy] = useState(""), [error, setError] = useState(""), [did, setDid] = useState("");
  const link = look.share, full = [text.trim(), link].filter(Boolean).join("\n");
  const run = (name: string, f: () => Promise<void>) => async () => { setBusy(name); setError(""); try { await f(); } catch (e) { setError(message(e)); } setBusy(""); };
  const flash = (what: string) => { setDid(what); setTimeout(() => setDid(""), 2200); };
  const write = run("post", async () => { const p = await api<{ caption: string; hashtags: string[] }>(`/api/looks/${look.id}/post`, { json: { tone } }); setText(`${p.caption}\n\n${p.hashtags.map((h) => `#${h}`).join(" ")}`); });
  const over = "mb-2 mt-6 text-xs font-bold uppercase tracking-wider text-muted";
  return (
    <Dialog open={open} onClose={onClose} label="Share this look" className="!w-[min(34rem,calc(100vw-2rem))]">
      <h2 className="text-2xl">Share this look</h2>
      <Alert>{error}</Alert>
      <p role="status" className="sr-only">{did}</p>

      <h3 className={`${over} !font-sans`}>1. Words to go with it</h3>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Tone of the post">{TONES.map(([v, t]) => <button key={v} className="chip !min-h-10 !bg-cream !px-4 aria-pressed:!bg-brand" aria-pressed={tone === v} onClick={() => setTone(v)}>{t}</button>)}</div>
      {text && <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} maxLength={700} aria-label="Your post" className="mt-3 w-full rounded-2xl bg-cream p-4" />}
      <div className="mt-3 flex flex-wrap gap-3">
        <button className="btn" disabled={!!busy} onClick={write}><Icon name="sparkle" size={18} />{busy === "post" ? "Writing…" : text ? "Write another" : "Write my post"}</button>
        {text && <button className="btn !bg-cream !text-brand" onClick={async () => flash((await copy(full)) ? "Copied" : "Could not copy")}>{did === "Copied" ? "Copied ✓" : link ? "Copy post and link" : "Copy post"}</button>}
      </div>

      <h3 className={`${over} !font-sans`}>2. A link friends can open</h3>
      {link ? <>
        <div className="flex gap-2"><input readOnly value={link} aria-label="Link to this look" onFocus={(e) => e.target.select()} className="min-h-12 w-full min-w-0 rounded-full bg-cream px-4 text-sm" /><button className="btn shrink-0 !bg-cream !text-brand" onClick={async () => flash((await copy(link)) ? "Link copied" : "Could not copy")}>{did === "Link copied" ? "Copied ✓" : "Copy"}</button></div>
        <div className="mt-3 flex flex-wrap gap-3">
          <a className="btn" target="_blank" rel="noopener" href={`https://wa.me/?text=${encodeURIComponent(full)}`}>WhatsApp</a>
          {typeof navigator !== "undefined" && "share" in navigator && <button className="btn !bg-cream !text-brand" onClick={() => void navigator.share({ text: text.trim() || look.title, url: link }).catch(() => {})}>More apps</button>}
          <button className="min-h-11 px-2 text-sm text-[#b3261e] underline underline-offset-3" disabled={!!busy} onClick={run("link", async () => { await api(`/api/looks/${look.id}/share`, { method: "DELETE" }); onLink(null); })}>Stop sharing</button>
        </div>
        <p className="mt-2 text-sm text-muted">Anyone with this link can see the picture and the clothes, with a button to buy them. Your name is not shown.</p>
      </> : <>
        <p className="text-muted">This look is private. A link shows the picture and the clothes, not your name, and you can switch it off at any time.</p>
        <button className="btn mt-3" disabled={!!busy} onClick={run("link", async () => onLink((await api<{ url: string }>(`/api/looks/${look.id}/share`, { method: "POST" })).url))}>{busy === "link" ? "Making it…" : "Make a link"}</button>
      </>}

      <h3 className={`${over} !font-sans`}>3. Or just the picture</h3>
      <div className="flex flex-wrap gap-3"><button className="btn !bg-cream !text-brand" onClick={run("pic", () => shareLook(look))}>Send picture</button><button className="btn !bg-cream !text-brand" onClick={run("pic", () => shareLook(look, true))}>Download</button></div>
    </Dialog>
  );
}
