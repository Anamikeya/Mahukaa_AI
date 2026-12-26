"use client";

export class ApiError extends Error { constructor(message: string, public code: string, public status: number) { super(message); } }
export async function api<T = { ok: true }>(path: string, init?: { method?: string; json?: unknown; form?: FormData; token?: string }): Promise<T> {
  const r = await fetch(path, {
    method: init?.method ?? (init?.json || init?.form ? "POST" : "GET"),
    headers: { ...(init?.json ? { "Content-Type": "application/json" } : {}), ...(init?.token ? { Authorization: `Bearer ${init.token}` } : {}) },
    body: init?.form ?? (init?.json ? JSON.stringify(init.json) : undefined),
  }).catch(() => null);
  if (!r) throw new ApiError("We could not connect. Please check your internet and try again.", "network", 0);
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new ApiError(j?.error?.message ?? "Something went wrong. Please try again.", j?.error?.code ?? "unknown", r.status);
  return j;
}
export const message = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Please try again.");
export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export const PHOTO_TYPES = "image/jpeg,image/png,image/webp";

/** Phone photos are several MB; shrink them first so the upload is quick on mobile data. */
export async function shrink(file: File): Promise<File> {
  if (file.size < 1_200_000) return file;
  try {
    const bmp = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.9));
    return blob ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : file;
  } catch { return file; }
}
export type Look = { id: string; status: "processing" | "completed" | "failed"; image_url: string | null; error: string | null };
/** Follows a try-on until it is ready. Gives up only after several failed checks in a row. */
export async function follow(get: () => Promise<Look>, alive: () => boolean): Promise<Look | null> {
  for (let misses = 0; alive();) {
    await new Promise((r) => setTimeout(r, 1800));
    try { const l = await get(); misses = 0; if (l.status !== "processing") return l; }
    catch (e) { if ((e instanceof ApiError && e.status === 404) || ++misses > 5) throw e; }
  }
  return null;
}
