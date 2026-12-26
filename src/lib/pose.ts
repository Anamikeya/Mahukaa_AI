export type Point = { x: number; y: number; visibility?: number };
export type Hint = { text: string; ready: boolean };
const no = (text: string): Hint => ({ text, ready: false });
const [NOSE, L_SHOULDER, R_SHOULDER, L_WRIST, R_WRIST, L_HIP, R_HIP, L_ANKLE, R_ANKLE] = [0, 11, 12, 15, 16, 23, 24, 27, 28];

/** One plain instruction for the person in front of the camera. Points are 0 to 1 within a picture `aspect` wide for each 1 high. */
export function poseHint(p: Point[] | undefined, aspect: number, light = 128): Hint {
  if (!p?.length) return no("Step into the picture");
  const seen = (i: number) => (p[i].visibility ?? 1) > 0.5 && p[i].x > 0.01 && p[i].x < 0.99 && p[i].y > 0.01 && p[i].y < 0.99;
  const mid = (a: number, b: number) => ({ x: (p[a].x + p[b].x) / 2, y: (p[a].y + p[b].y) / 2 });
  if (light < 55) return no("Find some more light");
  if (!seen(NOSE) || p[NOSE].y < 0.05 || !seen(L_ANKLE) || !seen(R_ANKLE)) return no("Step back until your feet show");
  const hips = mid(L_HIP, R_HIP), chest = mid(L_SHOULDER, R_SHOULDER);
  if (Math.max(p[L_ANKLE].y, p[R_ANKLE].y) - p[NOSE].y < 0.55) return no("Come a little closer");
  // The camera sees the person's left on its right.
  if (hips.x > 0.64) return no("Move to your right");
  if (hips.x < 0.36) return no("Move to your left");
  const wide = (p[L_SHOULDER].x - p[R_SHOULDER].x) * aspect, tall = hips.y - chest.y;
  if (wide < tall * 0.42) return no("Turn to face the camera");
  if (Math.abs(p[L_SHOULDER].y - p[R_SHOULDER].y) > wide * 0.3) return no("Stand up straight");
  // Hands held together at the waist are fine. Arms folded across the chest hide the clothes.
  const covers = (i: number) => p[i].x < p[L_SHOULDER].x && p[i].x > p[R_SHOULDER].x && p[i].y > chest.y && p[i].y < chest.y + tall * 0.45;
  if (covers(L_WRIST) || covers(R_WRIST)) return no("Unfold your arms");
  return { text: "Perfect. Hold still", ready: true };
}
/** Pairs of points joined by a line in the live outline. */
export const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]] as const;
