"use client";
import Link from "next/link";
import { useState } from "react";
import { api, message } from "./client";
import { Alert } from "./ui";

/** Sign up or log in, on its own page or inside the wardrobe without leaving it. */
export function AuthForm({ start = "signup", brand = false, onDone }: { start?: "signup" | "login"; /** For people coming to sell. */ brand?: boolean; onDone: () => void }) {
  const [mode, setMode] = useState(start), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const signup = mode === "signup";
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError("");
    try {
      await api(`/api/auth/${mode}`, { json: { name: f.get("name"), email: f.get("email"), password: f.get("password"), adult: f.get("adult") === "on" } });
      onDone();
    } catch (err) { setError(message(err)); setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="grid gap-4">
      <div><h1 className="text-3xl">{brand ? signup ? "Open your shop" : "Brand login" : signup ? "Create your wardrobe" : "Welcome back"}</h1>{brand && <p className="mt-1 text-muted">{signup ? "Create your account first. Your brand details come next." : "Manage your clothes, wallet and plan."}</p>}</div>
      {signup && <label className="field">Name<input name="name" className="input" autoComplete="name" required maxLength={80} /></label>}
      <label className="field">Email<input name="email" type="email" className="input" autoComplete="email" required /></label>
      <label className="field">Password<input name="password" type="password" className="input" autoComplete={signup ? "new-password" : "current-password"} minLength={signup ? 8 : undefined} required />{signup && <span className="font-normal text-muted">At least 8 characters</span>}</label>
      {signup && <label className="flex gap-3 text-[.95rem] leading-snug"><input name="adult" type="checkbox" required className="mt-0.5 h-5 w-5 shrink-0 accent-[#660000]" /><span>I am 18 or older. I will only add photos of myself, and I agree to them being stored and sent to Google Gemini to make my looks. I can delete them at any time. <Link href="/privacy" target="_blank" className="link">Privacy</Link></span></label>}
      <Alert>{error}</Alert>
      <button className="btn" disabled={busy}>{busy ? "One moment…" : signup ? "Create account" : "Log in"}</button>
      <p className="text-center">
        <button type="button" className="link" onClick={() => { setMode(signup ? "login" : "signup"); setError(""); }}>{signup ? "I already have an account" : "Create an account"}</button>
        {!signup && <> · <Link href="/forgot" className="link">Forgot password</Link></>}
      </p>
    </form>
  );
}
