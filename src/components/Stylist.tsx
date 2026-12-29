"use client";
import { useEffect, useRef } from "react";
import type { Piece } from "@/lib/closet";
import { rupees } from "./client";
import { Bar, Pic, type Go } from "./shop";
import { Alert, Icon } from "./ui";

export type Msg = { role: "user" | "assistant"; text: string; pieces?: Piece[]; ideas?: string[] };
const STARTERS = ["A winter wedding, as a guest", "Office wear under ₹2,000", "Something festive in red", "A gift for my sister"];

/** A chat with the AI stylist. Every piece it suggests can be opened, saved or tried on. */
export function Stylist({ chat, busy, error, likes, onSay, onNew, onLike, onTry, go, onBack }: { chat: Msg[]; busy: boolean; error: string; likes: Set<string>; onSay: (q: string) => void; onNew: () => void; onLike: (p: Piece) => void; onTry: (p: Piece) => void; go: Go; onBack: () => void }) {
  const end = useRef<HTMLDivElement>(null), last = chat.at(-1);
  useEffect(() => { if (chat.length) end.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [chat.length, busy]);
  const ideas = !busy && last?.role === "assistant" ? last.ideas ?? [] : [];
  return (
    <div className="mx-auto max-w-3xl">
      <Bar title="Stylist" onBack={onBack}>{chat.length > 0 && <button className="round text-brand" onClick={onNew} aria-label="Start a new chat"><Icon name="plus" size={20} /></button>}</Bar>
      {!chat.length && <div className="rise grid justify-items-center gap-3 py-6 text-center">
        <span className="grid h-20 w-20 place-items-center rounded-full bg-blush text-brand shadow-lift"><Icon name="sparkle" size={36} /></span>
        <h1 className="text-2xl font-bold">What are you dressing for?</h1><p className="max-w-sm text-muted">Tell me the occasion, your budget or a colour you love. I will pick pieces you can try on.</p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">{STARTERS.map((q) => <button key={q} className="chip" onClick={() => onSay(q)}>{q}</button>)}</div>
      </div>}
      <ol className="grid gap-4" aria-live="polite">
        {chat.map((m, i) => m.role === "user"
          ? <li key={i} className="rise ml-auto max-w-[85%] rounded-3xl rounded-br-lg bg-brand px-4 py-3 text-white"><span className="sr-only">You: </span>{m.text}</li>
          : <li key={i} className="rise min-w-0">
            <p className="max-w-[92%] rounded-3xl rounded-bl-lg bg-white px-4 py-3 shadow-soft"><span className="sr-only">Stylist: </span>{m.text}</p>
            {!!m.pieces?.length && <ul className="no-bar -mx-5 mt-3 flex gap-3 overflow-x-auto px-5 pb-2 lg:mx-0 lg:px-0">{m.pieces.map((p) => <li key={p.id} className="card relative w-40 shrink-0 !rounded-3xl p-2">
              <button className="block w-full text-left" onClick={() => go("piece", p.id)}><Pic src={p.image} className="aspect-[4/5] w-full rounded-2xl" />{p.featured && <span className="glass absolute left-3.5 top-3.5 px-2.5 py-0.5 text-[.7rem] font-medium">Featured</span>}<span className="mt-2 block truncate px-1 text-sm font-semibold">{p.title}</span><span className="block truncate px-1 text-[.8rem] text-muted">{p.price != null ? rupees(p.price) : p.brand}</span></button>
              <button onClick={() => onLike(p)} aria-pressed={likes.has(p.id)} aria-label={likes.has(p.id) ? `Remove ${p.title} from my wardrobe` : `Add ${p.title} to my wardrobe`} className={`absolute right-3.5 top-3.5 grid h-10 w-10 place-items-center ${likes.has(p.id) ? "rounded-full bg-brand shadow-lg" : "glass"}`}><Icon key={String(likes.has(p.id))} name={likes.has(p.id) ? "heart" : "heart-outline"} size={18} className={`text-white ${likes.has(p.id) ? "pop" : ""}`} /></button>
              <button onClick={() => onTry(p)} className="mt-2 flex min-h-10 w-full items-center justify-center gap-2 rounded-2xl bg-brand text-[.8rem] font-semibold text-white hover:bg-brand-dark"><Icon name="style" size={16} />Try it on</button>
            </li>)}</ul>}
          </li>)}
        {busy && <li className="rise w-fit rounded-3xl rounded-bl-lg bg-white px-4 py-3 text-muted shadow-soft" role="status">Choosing pieces for you…</li>}
      </ol>
      {ideas.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{ideas.map((q) => <button key={q} className="min-h-10 rounded-full bg-blush/60 px-4 text-sm text-brand-dark hover:bg-blush" onClick={() => onSay(q)}>{q}</button>)}</div>}
      <div className="mt-3"><Alert>{error}</Alert></div>
      <div ref={end} className="h-28" />
      <form className="fixed inset-x-0 bottom-20 z-10 mb-[env(safe-area-inset-bottom)] bg-gradient-to-t from-cream from-70% px-5 pb-3 pt-5 lg:bottom-0 lg:left-62 lg:pb-6" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget, q = String(new FormData(f).get("q")).trim(); if (q && !busy) { onSay(q); f.reset(); } }}>
        <div className="mx-auto flex max-w-3xl gap-2"><input name="q" maxLength={500} autoComplete="off" aria-label="Message the stylist" placeholder="Ask for an outfit…" className="min-h-13 w-full min-w-0 rounded-full bg-white px-5 shadow-lift placeholder:text-muted" /><button className="round !h-13 !w-13 !bg-brand !text-white" disabled={busy} aria-label="Send"><Icon name="chevron" size={22} /></button></div>
      </form>
    </div>
  );
}
