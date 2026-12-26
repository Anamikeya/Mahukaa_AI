"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, message } from "../client";
import { Alert } from "../ui";

type Row = { id: number; name: string; website: string | null; email: string; status: string; plan: string; tryons: string; clothes: number };
export function AdminBrands({ rows }: { rows: Row[] }) {
  const router = useRouter(), [error, setError] = useState("");
  const set = (id: number, json: object) => async () => { setError(""); try { await api(`/api/admin/brands/${id}`, { method: "PATCH", json }); router.refresh(); } catch (e) { setError(message(e)); } };
  return (
    <><Alert>{error}</Alert><div className="overflow-x-auto"><table className="w-full min-w-3xl text-left"><thead className="text-muted"><tr>{["Brand", "Plan", "Try-ons", "Clothes", "Status", "Actions"].map((h) => <th key={h} className="py-2 pr-4 font-normal">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.id} className="border-t border-line align-top"><td className="py-3 pr-4"><span className="font-medium">{r.name}</span><span className="block text-[.95rem] text-muted">{r.email}</span>{r.website && <a className="link text-[.95rem]" href={r.website} target="_blank" rel="noopener noreferrer nofollow">{r.website}</a>}</td><td className="py-3 pr-4">{r.plan}</td><td className="py-3 pr-4">{r.tryons}</td><td className="py-3 pr-4">{r.clothes}</td><td className="py-3 pr-4">{r.status}</td>
        <td className="flex flex-wrap gap-2 py-3">{r.status !== "approved" && <button className="btn" onClick={set(r.id, { status: "approved" })}>Approve</button>}{r.status !== "suspended" && <button className="btn btn-quiet" onClick={() => { if (confirm(`Suspend ${r.name}? Try-on stops for them everywhere.`)) void set(r.id, { status: "suspended" })(); }}>Suspend</button>}</td></tr>)}</tbody></table></div></>
  );
}
