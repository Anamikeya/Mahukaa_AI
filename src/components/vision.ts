"use client";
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
