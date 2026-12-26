"use client";
import Link from "next/link";
import { useState } from "react";
import { Shell } from "@/components/AuthPage";
import { api, message } from "@/components/client";
import { Alert } from "@/components/ui";

export default function Reset() {
  const [done, setDone] = useState(false), [error, setError] = useState("");
  return (
    <Shell>
      {done ? <><h1 className="mb-3 text-3xl">Password changed</h1><p>Every device has been signed out. <Link href="/login" className="link">Log in</Link></p></> : (
        <form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); setError(""); try { await api("/api/auth/reset", { json: { password: new FormData(e.currentTarget).get("password"), token: new URLSearchParams(location.search).get("token") ?? "" } }); setDone(true); } catch (x) { setError(message(x)); } }}>
          <h1 className="text-3xl">Choose a new password</h1>
          <label className="field">New password<input name="password" type="password" minLength={8} className="input" autoComplete="new-password" required /></label>
          <Alert>{error}</Alert><button className="btn">Save password</button>
        </form>
      )}
    </Shell>
  );
}
