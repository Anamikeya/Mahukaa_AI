import type { Shop } from "@/lib/closet";
import { KIND_PLURAL } from "@/lib/kinds";

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
// eslint-disable-next-line @next/next/no-img-element -- small files, nothing for the image optimiser to do
const Img = ({ src, className }: { src: string; className: string }) => <img src={src} alt="" loading="lazy" className={`bg-blush/50 object-cover object-top ${className}`} />;
const pieces = (n: number) => `${n} ${n === 1 ? "piece" : "pieces"}`;
export const NewBadge = () => <span className="inline-block rounded-full bg-brass px-3 py-1 text-[.75rem] font-semibold text-night">New brand</span>;

/** The wide picture at the top of the Shop that introduces one brand. */
export function BrandBanner({ s, action = "Visit shop" }: { s: Shop; action?: string }) {
  const [a, b, c] = s.images;
  // The name shrinks until its longest word fits on one line.
  const longest = Math.max(1, ...s.name.split(/\s+/).map((w) => w.length));
  return (
    <span className="@container relative flex h-60 w-full overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand to-night text-left text-white shadow-lift lg:h-72">
      <span className="flex min-w-0 flex-1 flex-col items-start justify-center gap-2 p-5 lg:p-9">
        {s.isNew && <NewBadge />}
        <span style={{ "--w": longest * .58 } as React.CSSProperties} className="display line-clamp-3 shrink-0 text-[max(1rem,min(2.1rem,max(1.3rem,5cqw),(54cqw-2.5rem)/var(--w)))] font-semibold leading-tight [overflow-wrap:anywhere] lg:text-[max(1rem,min(2.1rem,max(1.3rem,5cqw),(45cqw-4.5rem)/var(--w)))]">{s.name}</span>
        <span className="line-clamp-2 shrink-0 text-sm text-white/85">{s.about || `${pieces(s.count)}${s.from != null ? `, from ${rupees(s.from)}` : ""}`}</span>
        <span className="mt-1 rounded-full bg-white px-4 py-2 text-sm font-semibold text-brand">{action}</span>
      </span>
      <span className="flex w-[46%] shrink-0 gap-1.5 lg:w-[55%]">
        {a && <Img src={a} className="h-full min-w-0 flex-[1.4]" />}
        {b && <Img src={b} className="hidden h-full min-w-0 flex-1 sm:block" />}
        {c && <Img src={c} className="hidden h-full min-w-0 flex-1 lg:block" />}
      </span>
    </span>
  );
}

/** A brand in a list of brands. */
export const BrandCard = ({ s }: { s: Shop }) => (
  <span className="card block h-full !rounded-[1.75rem] p-2.5 text-left transition hover:shadow-lift">
    <span className="grid h-40 grid-cols-3 grid-rows-[minmax(0,1fr)] gap-1 overflow-hidden rounded-[1.35rem] lg:h-48">{s.images.map((src, i) => <Img key={src} src={src} className={`h-full w-full ${s.images.length === 1 ? "col-span-3" : s.images.length === 2 && !i ? "col-span-2" : ""}`} />)}</span>
    <span className="flex items-start justify-between gap-2 px-1.5 pb-1 pt-3"><span className="min-w-0"><span className="display block truncate text-lg font-semibold">{s.name}</span><span className="block truncate text-sm text-muted">{pieces(s.count)}{s.kinds.length > 0 && ` · ${s.kinds.slice(0, 2).map((k) => KIND_PLURAL[k]).join(", ")}`}</span></span>{s.isNew && <span className="shrink-0"><NewBadge /></span>}</span>
  </span>
);
