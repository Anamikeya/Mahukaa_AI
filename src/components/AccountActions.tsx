"use client";
import { useState } from "react";
import { api, message } from "./client";
import { Alert, Dialog } from "./ui";

export function AccountActions() {
  const [open, setOpen] = useState(false), [error, setError] = useState("");
  return (
    <div className="flex flex-wrap gap-3">
      <button className="btn" onClick={async () => { await api("/api/auth/logout", { method: "POST" }).catch(() => {}); window.location.replace("/"); }}>Log out</button>
      <button className="btn btn-quiet" onClick={() => setOpen(true)}>Delete my account</button>
      <Dialog open={open} onClose={() => setOpen(false)} label="Delete my account"><form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); setError(""); try { await api("/api/auth/delete", { json: { password: new FormData(e.currentTarget).get("password") } }); window.location.replace("/"); } catch (x) { setError(message(x)); } }}>
        <h2 className="text-2xl">Delete your account?</h2><p>All your photos, looks and measurements are removed at once, and any try-ons you bought are lost. This cannot be undone.</p>
        <label className="field">Your password<input name="password" type="password" className="input" autoComplete="current-password" required /></label><Alert>{error}</Alert><button className="btn">Delete everything</button></form></Dialog>
    </div>
  );
}
