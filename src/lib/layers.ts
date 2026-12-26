import { z } from "zod";

/** What an AI edit may change. Everything outside it keeps the look's own pixels. */
export const AREAS = ["all", "background", "clothes", "hair", "brush"] as const;
export type Area = (typeof AREAS)[number];

const unit = z.number().min(0).max(1);
/** Brush marks, as x, y pairs. All sizes are thousandths of the picture's width and height. */
export const Strokes = z.array(z.object({ r: z.number().min(2).max(300), p: z.array(z.number().int().min(-200).max(1200)).min(2).max(2000) })).max(60);
export type Stroke = z.infer<typeof Strokes>[number];
const base = { id: z.string().min(1).max(32), on: z.boolean(), opacity: unit };
export const Layer = z.discriminatedUnion("kind", [
  z.object({ ...base, kind: z.literal("ai"), edit: z.string().max(32), name: z.string().max(200), area: z.enum(AREAS), strokes: Strokes.optional() }),
  z.object({ ...base, kind: z.literal("text"), text: z.string().max(80), x: unit, y: unit, size: z.number().min(2).max(30), color: z.string().regex(/^#[0-9a-f]{6}$/i) }),
]);
export type Layer = z.infer<typeof Layer>;
const tune = z.number().min(50).max(150);
/** Bottom layer first. */
export const Design = z.object({ layers: z.array(Layer).max(20), tune: z.object({ light: tune, contrast: tune, colour: tune }) });
export type Design = z.infer<typeof Design>;
export const PLAIN: Design = { layers: [], tune: { light: 100, contrast: 100, colour: 100 } };
