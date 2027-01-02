"use client";
import { isClothing, type Placeable } from "@/lib/kinds";
import { frame, layerOf, placeOn, type Dot } from "@/lib/place";
/** Google MediaPipe, run on the visitor's own device. Loaded only when the camera or the editor needs it. */
const load = async () => { const v = await import("@mediapipe/tasks-vision"); return { v, files: await v.FilesetResolver.forVisionTasks("/vision") }; };
/** The graphics chip is faster, but not every phone allows it. */
async function either<T>(make: (delegate: "GPU" | "CPU") => Promise<T>) { try { return await make("GPU"); } catch { return make("CPU"); } }

export const poseFinder = async () => { const { v, files } = await load(); return either((delegate) => v.PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: "/vision/pose.task", delegate }, runningMode: "VIDEO", numPoses: 1 })); };

type Part = "background" | "hair" | "clothes";
const CLASS: Record<Part, number> = { background: 0, hair: 1, clothes: 4 };
let cutter: Promise<import("@mediapipe/tasks-vision").ImageSegmenter> | undefined;
const cut = () => (cutter ??= load().then(({ v, files }) => either((delegate) => v.ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetPath: "/vision/parts.tflite", delegate }, runningMode: "IMAGE", outputConfidenceMasks: true, outputCategoryMask: false }))).catch((e) => { cutter = undefined; throw e; }));

/** A see-through mask of one part of the picture. It covers that part in either image, so a longer hem or higher bun is not cut off. */
export async function partMask(part: Part, images: HTMLImageElement[]) {
  const seg = await cut(); let sum: Float32Array | null = null, w = 0, h = 0;
  for (const img of images) {
    // Same small size for both, so the two masks line up.
    const c = document.createElement("canvas"); c.width = 384; c.height = Math.round((384 * images[0].naturalHeight) / images[0].naturalWidth); c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const r = seg.segment(c), m = r.confidenceMasks![CLASS[part]], a = m.getAsFloat32Array();
    if (sum) { for (let i = 0; i < sum.length; i++) sum[i] = Math.max(sum[i], a[i]); } else { sum = a.slice(); w = m.width; h = m.height; }
    r.close();
  }
  const out = document.createElement("canvas"); out.width = w; out.height = h;
  const ctx = out.getContext("2d")!, px = ctx.createImageData(w, h);
  sum!.forEach((v, i) => { const t = Math.min(1, Math.max(0, (v - 0.2) / 0.4)); px.data[i * 4 + 3] = 255 * t * t * (3 - 2 * t); });
  ctx.putImageData(px, 0, 0);
  return out;
}

/* ---------- The rough preview at the mirror. Runs here, so it costs nothing and the photo stays on the device. ---------- */

let posing: Promise<import("@mediapipe/tasks-vision").PoseLandmarker> | undefined;
/** The body in a still picture, in that picture's pixels. Null when nobody is clearly there. */
async function bodyIn(c: HTMLCanvasElement): Promise<Dot[] | null> {
  const finder = await (posing ??= load().then(({ v, files }) => either((delegate) => v.PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: "/vision/pose.task", delegate }, runningMode: "IMAGE", numPoses: 1 }))).catch((e) => { posing = undefined; throw e; }));
  const p = finder.detect(c).landmarks[0];
  return p && [11, 12, 23, 24].every((i) => (p[i].visibility ?? 1) > 0.4) ? p.map((q) => ({ x: q.x * c.width, y: q.y * c.height })) : null;
}
const canvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
async function picture(url: string) { const i = new Image(); i.src = url; await i.decode(); return i; }
function drawn(i: HTMLImageElement, most: number) { const s = Math.min(1, most / Math.max(i.naturalWidth, i.naturalHeight)), c = canvas(i.naturalWidth * s, i.naturalHeight * s); c.getContext("2d")!.drawImage(i, 0, 0, c.width, c.height); return c; }

type Cut = { image: HTMLCanvasElement; x: number; y: number; w: number; h: number; body?: Dot[] };
/** Trims a see-through picture to what is left of it. Null when almost nothing, or almost everything, is left. */
function trim(c: HTMLCanvasElement, px: ImageData, body?: Dot[]): Cut | null {
  let l = c.width, t = c.height, r = -1, b = -1, n = 0;
  for (let i = 3, k = 0; i < px.data.length; i += 4, k++) if (px.data[i] > 90) { const x = k % c.width, y = (k / c.width) | 0; n++; if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
  const share = n / (c.width * c.height); if (share < 0.01 || share > 0.93) return null;
  c.getContext("2d")!.putImageData(px, 0, 0);
  const image = canvas(r - l + 1, b - t + 1); image.getContext("2d")!.drawImage(c, -l, -t);
  return { image, x: l, y: t, w: image.width, h: image.height, body };
}
/** Takes away a plain background by spreading inwards from the edges. */
function offPlain(c: HTMLCanvasElement, again = true): Cut | null {
  const ctx = c.getContext("2d")!, px = ctx.getImageData(0, 0, c.width, c.height), d = px.data, { width: w, height: h } = c, edge: number[] = [];
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) edge.push(y * w, y * w + w - 1);
  const typical = (o: number) => { const a = edge.map((k) => d[k * 4 + o]).sort((p, q) => p - q); return a[a.length >> 1]; }, bg = [typical(0), typical(1), typical(2)];
  const off = (k: number, r: number, g: number, b: number) => Math.abs(d[k * 4] - r) + Math.abs(d[k * 4 + 1] - g) + Math.abs(d[k * 4 + 2] - b), far = (k: number) => off(k, bg[0], bg[1], bg[2]);
  // Close to the background, or fading away from it slowly as a soft shadow does. A shadow keeps the background's tint; pale cloth has its own.
  const tint = (k: number) => Math.abs(d[k * 4] - d[k * 4 + 1] - bg[0] + bg[1]) + Math.abs(d[k * 4 + 1] - d[k * 4 + 2] - bg[1] + bg[2]);
  const plain = (k: number, from = k) => { const n = far(k); if (tint(k) > 11) return false; return n < 24 || (n < 110 && off(k, d[from * 4], d[from * 4 + 1], d[from * 4 + 2]) < 9); };
  const seen = new Uint8Array(w * h), todo = edge.filter((k) => far(k) < 40);
  if (todo.length < edge.length * 0.55) return null; // a busy background cannot be taken away like this
  for (const k of todo) seen[k] = 1;
  while (todo.length) { const k = todo.pop()!, x = k % w; d[k * 4 + 3] = 0; for (const n of [x ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w]) if (n >= 0 && n < w * h && !seen[n] && plain(n, k)) { seen[n] = 1; todo.push(n); } }
  const cut = trim(c, px);
  if (!cut || !again) return cut;
  // Still a full rectangle: the photo has a border around it, so look again inside.
  const inside = cut.image.getContext("2d")!.getImageData(0, 0, cut.w, cut.h).data; let solid = 0; for (let i = 3; i < inside.length; i += 4) if (inside[i] > 90) solid++;
  if (solid < cut.w * cut.h * 0.96 || cut.w < 40 || cut.h < 40) return cut;
  const inner = canvas(cut.w - 8, cut.h - 8); inner.getContext("2d")!.drawImage(cut.image, -4, -4);
  return offPlain(inner, false) ?? cut;
}
/** Only the clothes a model is wearing, and only the half that is for sale. */
async function offModel(url: string, kind: string, title = "") {
  const c = drawn(await picture(url), 640), body = await bodyIn(c);
  if (!body) return null;
  const mask = await partMask("clothes", [await picture(url)]), ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.globalCompositeOperation = "destination-in"; ctx.drawImage(mask, 0, 0, c.width, c.height); ctx.globalCompositeOperation = "source-over";
  const f = frame(body);
  // A kurta hangs to the knees, a shirt to the hips. What is below that is the model's own.
  if (kind === "top") ctx.clearRect(0, f.hips.y + (/kurt|tunic|anarkali|kameez|angrakha/i.test(title) ? Math.max(f.torso * 0.45, (f.feet.y - f.hips.y) * 0.62) : f.torso * 0.45), c.width, c.height);
  if (kind === "bottom") ctx.clearRect(0, 0, c.width, f.hips.y - f.torso * 0.15);
  return trim(c, ctx.getImageData(0, 0, c.width, c.height), body);
}
/** When a piece cannot be cut out: its photo as a small rounded card. */
async function card(url: string): Promise<Cut> {
  const i = await picture(url), s = Math.min(i.naturalWidth, i.naturalHeight), c = canvas(300, 300), ctx = c.getContext("2d")!;
  ctx.beginPath(); ctx.roundRect(4, 4, 292, 292, 60); ctx.clip(); ctx.drawImage(i, (i.naturalWidth - s) / 2, (i.naturalHeight - s) / 2, s, s, 0, 0, 300, 300);
  return { image: c, x: 0, y: 0, w: 300, h: 300 };
}
const cuts = new Map<string, Promise<Cut>>();
const cutOut = (url: string, kind: string, title?: string) => {
  let c = cuts.get(url);
  if (!c) cuts.set(url, (c = (async () => (isClothing(kind) ? await offModel(url, kind, title).catch(() => null) : null) ?? offPlain(drawn(await picture(url), 420)) ?? card(url))()));
  c.catch(() => cuts.delete(url));
  return c;
};
let last: { url: string; c: HTMLCanvasElement; body: Promise<Dot[] | null> } | null = null;
/** The chosen pieces laid on the photo like paper cut-outs. Null when the photo does not show a body clearly enough. */
export async function dressUp(photo: string, pieces: (Placeable & { image: string; way?: string })[]): Promise<Blob | null> {
  if (last?.url !== photo) { const c = drawn(await picture(photo), 1100); last = { url: photo, c, body: bodyIn(c) }; }
  const { c, body } = last, dots = await body;
  if (!dots) return null;
  const all = await Promise.all(pieces.map(async (p) => ({ p, cut: await cutOut(p.image, p.category, p.title) })));
  const out = canvas(c.width, c.height), ctx = out.getContext("2d")!; ctx.drawImage(c, 0, 0);
  ctx.shadowColor = "rgb(40 10 10 / .45)"; ctx.shadowBlur = c.width / 90; ctx.shadowOffsetY = c.width / 260;
  for (const { p, cut } of all.sort((a, b) => layerOf(a.p) - layerOf(b.p))) for (const b of placeOn(p, dots, cut, cut.body)) {
    const w = b.half ? cut.w / 2 : cut.w; ctx.drawImage(cut.image, b.half === "right" ? cut.w / 2 : 0, 0, w, cut.h, b.x, b.y, b.w, b.h);
  }
  return new Promise((done) => out.toBlob(done, "image/jpeg", 0.88));
}
