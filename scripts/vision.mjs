// Puts Google's MediaPipe files where the browser can load them from our own site, so camera frames never leave the phone.
// Runs before dev and build. Downloads each model once and checks it is the exact file we tested.
import { createHash } from "node:crypto";
import fs from "node:fs";

const OUT = "public/vision", MODELS = "https://storage.googleapis.com/mediapipe-models";
const FILES = {
  "pose.task": [`${MODELS}/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`, "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a"],
  "parts.tflite": [`${MODELS}/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite`, "c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0"],
};
fs.mkdirSync(OUT, { recursive: true });
for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) fs.cpSync(`node_modules/@mediapipe/tasks-vision/wasm/${f}`, `${OUT}/${f}`);
const sum = (b) => createHash("sha256").update(b).digest("hex");
await Promise.all(Object.entries(FILES).map(async ([name, [url, sha]]) => {
  const to = `${OUT}/${name}`;
  if (fs.existsSync(to) && sum(fs.readFileSync(to)) === sha) return;
  const r = await fetch(url); if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer());
  if (sum(b) !== sha) throw new Error(`${name} is not the expected file: ${sum(b)}`);
  fs.writeFileSync(to, b);
}));
