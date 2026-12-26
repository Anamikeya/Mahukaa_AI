"use client";
import { useState } from "react";
import { Shell } from "@/components/AuthPage";
import { api, message } from "@/components/client";
import { Alert } from "@/components/ui";

export default function Forgot() {
  const [sent, setSent] = useState(false), [error, setError] = useState("");
  return (
    <Shell>
      {sent ? <><h1 className="mb-3 text-3xl">Check your email</h1><p>If that address has an account, a link to choose a new password is on its way. It works for one hour.</p></> : (
        <form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); setError(""); try { await api("/api/auth/forgot", { json: { email: new FormData(e.currentTarget).get("email") } }); setSent(true); } catch (x) { setError(message(x)); } }}>
          <h1 className="text-3xl">Reset your password</h1>
          <label className="field">Email<input name="email" type="email" className="input" autoComplete="email" required /></label>
          <Alert>{error}</Alert><button className="btn">Email me a link</button>
        </form>
      )}
    </Shell>
  );
}
