"use client";
import { Board } from "./Board";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Measurements } from "@/db/schema";
import type { Piece, Shop } from "@/lib/closet";
import { AuthForm } from "./AuthForm";
import { BrandPage, Brands, Listing, openList, ShopNav } from "./catalog";
import { Camera, canFilm } from "./Camera";
import { api, ApiError, follow, message, PHOTO_TYPES, shrink, type Look } from "./client";
import { wearWith } from "@/lib/kinds";
import { Mirror } from "./Mirror";
import { Home, Looks, LookView, Mine, Pic, PieceView, Profile, SizeForm, type SavedLook, type View } from "./shop";
import { Stylist, type Msg } from "./Stylist";
import { Alert, CancelTry, Dialog, holdFor, Icon, Logo, type Hold } from "./ui";

const Studio = dynamic(() => import("./Studio").then((m) => m.Studio), { ssr: false });
export type Photo = { id: string; url: string; tips: string[] };
type Props = { user: { name: string; measurements: Measurements | null } | null; pieces: Piece[]; shops: Shop[]; day: number; add: boolean; limit: number; demo: boolean };
type Panel = "" | "auth" | "photos" | "size";

const media = (q: string) => (cb: () => void) => { const m = matchMedia(q); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); };
const CALM = "(prefers-reduced-motion: reduce)";
let gl: boolean | undefined;
const hasGl = () => (gl ??= (() => { try { const c = document.createElement("canvas").getContext("webgl2"); c?.getExtension("WEBGL_lose_context")?.loseContext(); return !!c; } catch { return false; } })());
const VIEWS: View[] = ["home", "brands", "brand", "closet", "mine", "mirror", "looks", "profile", "piece", "look", "studio", "stylist", "style"];
const TABS = [["home", "home", "Shop"], ["mine", "hanger", "Wardrobe"], ["mirror", "style", "Mirror"], ["looks", "heart", "Looks"], ["profile", "person", "Profile"]] as const;
/** Screens live in the address bar, so the phone's back button works between them. */
const go = (view: View, id?: string) => { window.history.pushState(null, "", `/tryon?${new URLSearchParams({ view, ...(id && { [view === "look" || view === "studio" ? "look" : view === "brand" ? "brand" : "piece"]: id }) })}`); window.scrollTo(0, 0); };

export function Wardrobe({ user, pieces: first, shops, day, add, limit, demo }: Props) {
  const params = useSearchParams(), piece = params.get("piece") ?? "", asked = params.get("view") as View | null, view: View = asked && VIEWS.includes(asked) ? asked : piece ? "piece" : params.get("brand") ? "brand" : "home";
  const me = user;
  const [seen, setSeen] = useState<Piece[]>([]), [worn, setWorn] = useState<Piece[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]), [photo, setPhoto] = useState<Photo | null>(null), [looks, setLooks] = useState<SavedLook[]>([]), [left, setLeft] = useState(limit), [credits, setCredits] = useState(0), [hold, setHold] = useState<Hold | null>(null);
  const [base, setBase] = useState<SavedLook | null>(null), [done, setDone] = useState<SavedLook | null>(null), [busy, setBusy] = useState<Piece | null>(null);
  const [panel, setPanel] = useState<Panel>(add && user ? "photos" : ""), [error, setError] = useState(""), [uploading, setUploading] = useState(false), [filming, setFilming] = useState(false);
  const [likes, setLikes] = useState<Set<string>>(() => new Set()), [mine, setMine] = useState<Piece[]>([]), [chat, setChat] = useState<Msg[]>([]), [thinking, setThinking] = useState(false), [chatError, setChatError] = useState("");
  const waiting = useRef<Piece | Piece[] | null>(add && user ? first.find((p) => p.id === piece) ?? null : null), alive = useRef(true);
  const calm = useSyncExternalStore(media(CALM), () => matchMedia(CALM).matches, () => false);
  const three = useSyncExternalStore(() => () => {}, hasGl, () => true);
  const film = useSyncExternalStore(() => () => {}, canFilm, () => false);

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const load = useCallback(async () => {
    const [p, l, k] = await Promise.all([api<{ photos: Photo[] }>("/api/photos"), api<{ looks: SavedLook[]; left: number; credits: number }>("/api/looks"), api<{ ids: string[]; pieces: Piece[] }>("/api/likes")]);
    setLikes(new Set(k.ids)); setMine(k.pieces); setPhotos(p.photos); setPhoto((c) => p.photos.find((x) => x.id === c?.id) ?? p.photos[0] ?? null); setLooks(l.looks); setLeft(l.left); setCredits(l.credits);
    return l.looks;
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the signed-in person's photos once
  useEffect(() => { if (user) load().catch(() => {}); }, [user, load]);

  const start = useCallback(async (what: Piece | Piece[], on: Photo | null, over: SavedLook | null, bought: number) => {
    const all = [what].flat(), p = all[0];
    setBusy(p); setDone(null); setError("");
    // At the mirror the look appears in the mirror. Everywhere else it gets its own screen.
    const here = new URLSearchParams(window.location.search).get("view"), fresh = here !== "mirror";
    if (fresh) go("look", "new");
    try {
      const ask = (credit?: true) => api<{ look: Look; left?: number; credits?: number; cancel_ms?: number }>("/api/looks", { json: { ...(all.length > 1 ? { garments: all.map((x) => x.id) } : { garment: p.id }), ways: Object.fromEntries(all.flatMap((x) => (x.way ? [[x.id, x.way]] : []))), ...(over ? { look: over.id } : { photo: on!.id }), credit } });
      // Never spend a bought try-on in place of a free one without asking.
      const r = await ask().catch((e) => { if (e instanceof ApiError && e.code === "quota_used" && bought && confirm(`This brand has no free try-ons left this month. Use 1 of the ${bought} you bought?`)) return ask(true); throw e; });
      if (r.left !== undefined) { setLeft(r.left); setCredits(r.credits ?? 0); }
      setHold(holdFor(`/api/looks/${r.look.id}`, r.cancel_ms));
      const l = r.look.status === "processing" ? await follow(async () => (await api<{ look: Look }>(`/api/looks/${r.look.id}`)).look, () => alive.current) : r.look;
      if (!l) return;
      if (l.status === "failed") throw Object.assign(new Error(), { shown: l.error });
      const look = (await load()).find((x) => x.id === l.id);
      if (look) setDone(look);
      setBase(null);
    } catch (e) { setError((e as { shown?: string }).shown ?? message(e)); load().catch(() => {}); if (fresh && new URLSearchParams(window.location.search).get("look") === "new") window.history.back(); }
    setBusy(null); setHold(null);
  }, [load]);
  const tryOn = useCallback((p: Piece | Piece[], onLook = false) => {
    // A whole styled look starts from the shopper's photo, unless they asked to add several pieces to an earlier look.
    const over = Array.isArray(p) && !onLook ? null : base;
    if (busy) { go("look", "new"); return; }
    if (!me || (!photo && !over)) { waiting.current = p; setPanel(me ? "photos" : "auth"); return; }
    void start(p, photo, over, credits);
  }, [busy, me, photo, base, start, credits]);

  async function upload(file?: File) {
    if (!file) return;
    setUploading(true); setError("");
    try {
      const fd = new FormData(); fd.set("photo", await shrink(file));
      const { photo: p } = await api<{ photo: Photo }>("/api/photos", { form: fd });
      setPhotos((c) => [p, ...c]); setPhoto(p); setBase(null); setDone(null);
      if (!p.tips.length || waiting.current) setPanel("");
      const w = waiting.current; waiting.current = null;
      if (w) void start(w, p, null, credits);
    } catch (e) { setError(message(e)); }
    setUploading(false);
  }
  async function removePhoto(p: Photo) {
    if (!confirm("Delete this photo for good? Looks you made with it stay until you delete them.")) return;
    try { await api(`/api/photos/${p.id}`, { method: "DELETE" }); const rest = photos.filter((x) => x.id !== p.id); setPhotos(rest); if (photo?.id === p.id) { setPhoto(rest[0] ?? null); setDone(null); } } catch (e) { setError(message(e)); }
  }
  const heart = async (l: SavedLook) => {
    const put = (saved: boolean) => { setLooks((c) => c.map((x) => (x.id === l.id ? { ...x, saved } : x))); setDone((d) => (d?.id === l.id ? { ...d, saved } : d)); };
    put(!l.saved); setError("");
    try { await api(`/api/looks/${l.id}`, { method: "PATCH", json: { saved: !l.saved } }); } catch (e) { put(l.saved); setError(message(e)); }
  };
  const like = async (p: Piece) => {
    if (!me) { setPanel("auth"); return; }
    const on = !likes.has(p.id), put = (v: boolean) => { setLikes((c) => { const n = new Set(c); if (v) n.add(p.id); else n.delete(p.id); return n; }); setMine((c) => (v ? [p, ...c.filter((x) => x.id !== p.id)] : c.filter((x) => x.id !== p.id))); };
    put(on); setError("");
    try { await api("/api/likes", { json: { garment: p.id, on } }); } catch (e) { put(!on); setError(message(e)); }
  };
  const emptyWardrobe = async () => {
    if (!confirm(`Remove all ${mine.length} pieces from your wardrobe? Looks you have made stay in Looks.`)) return;
    const was = { likes, mine }; setLikes(new Set()); setMine([]); setError("");
    try { await api("/api/likes", { method: "DELETE" }); } catch (e) { setLikes(was.likes); setMine(was.mine); setError(message(e)); }
  };
  const say = async (q: string) => {
    if (thinking) return;
    const next: Msg[] = [...chat, { role: "user", text: q.slice(0, 500) }];
    setChat(next); setThinking(true); setChatError("");
    if (new URLSearchParams(window.location.search).get("view") !== "stylist") go("stylist");
    try {
      const r = await api<{ reply: string; pieces: Piece[]; ideas: string[] }>("/api/stylist", { json: { messages: next.slice(-15).map(({ role, text }) => ({ role, text })) } });
      if (alive.current) setChat([...next, { role: "assistant", text: r.reply, pieces: r.pieces, ideas: r.ideas }]);
    } catch (e) { setChatError(message(e)); }
    setThinking(false);
  };
  const linked = (l: SavedLook, share: string | null) => { setLooks((c) => c.map((x) => (x.id === l.id ? { ...x, share } : x))); setDone((d) => (d?.id === l.id ? { ...d, share } : d)); };
  const gone = (l: SavedLook) => { setLooks((c) => c.filter((x) => x.id !== l.id)); if (done?.id === l.id) setDone(null); if (base?.id === l.id) setBase(null); go("looks"); };
  const addPiece = (l: SavedLook) => { setBase(l); setDone(null); setWorn([]); go("closet"); };
  const close = () => { setPanel(""); waiting.current = null; setError(""); };

  const before = base?.image_url ?? photo?.url ?? null, sized = !!me?.measurements && Object.keys(me.measurements).length > 0;
  const openPhotos = () => setPanel(me ? "photos" : "auth"), openSize = () => setPanel(me ? "size" : "auth");
  const known = useMemo(() => new Map([...mine, ...first, ...seen, ...chat.flatMap((m) => m.pieces ?? [])].map((p) => [p.id, p])), [mine, first, seen, chat]);
  const lookId = params.get("look"), look = lookId === "new" ? done : looks.find((l) => l.id === lookId) ?? null, shown = known.get(piece), shop = shops.find((s) => s.slug === params.get("brand"));
  // A screen whose piece or look is no longer there falls back to the list it came from.
  const at: View = view === "piece" && !shown ? "closet" : view === "brand" && !shop ? "brands" : (view === "look" && !look && !(lookId === "new" && busy)) || (view === "studio" && (!look || lookId === "new")) ? "looks" : view === "mirror" && !three ? "closet" : view;
  const tab = ["piece", "closet", "brands", "brand"].includes(at) ? "home" : at === "look" || at === "studio" ? "looks" : at;
  const back = (to: View) => () => (window.history.length > 1 ? window.history.back() : go(to));
  /** Remembers pieces from any page of the shop, so opening one is instant. */
  const remember = (p: Piece[]) => setSeen((c) => { const had = new Set(c.map((x) => x.id)), fresh = p.filter((x) => !had.has(x.id)); return fresh.length ? [...c, ...fresh] : c; });
  const act = { likes, onLike: like, onTry: tryOn, go }, listing = { ...act, shops, onSeen: remember, onStylist: (q: string) => void say(q) };
  const mirrorTo = useRef("");
  useEffect(() => { // Opening the mirror from a piece puts that piece on.
    if (view !== "mirror") { mirrorTo.current = ""; return; }
    if (!shown || mirrorTo.current === shown.id) return;
    mirrorTo.current = shown.id;
     
    setWorn((c) => (c.some((x) => x.id === shown.id) ? c : wearWith(c, shown) ?? c));
  }, [view, shown]);

  const kinds = [...new Set(shops.flatMap((s) => s.kinds))], tabs = TABS.filter(([v]) => v !== "mirror" || three);
  const note = base ? <>Adding to your “{base.title}” look. <button className="link" onClick={() => setBase(null)}>Start fresh</button></> : null;
  return (
    <div className="min-h-dvh bg-cream lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-1 rounded-r-[2rem] bg-white p-5 shadow-lift lg:flex">
        <div className="px-3 pb-8 pt-3"><Logo /></div>
        <nav aria-label="Main" className="grid gap-1">{[...tabs, ["style", "swap", "Style a look"] as const, ["stylist", "sparkle", "Stylist"] as const].map(([v, icon, text]) => <button key={v} onClick={() => go(v)} aria-current={tab === v ? "page" : undefined} className={`flex min-h-12 items-center gap-3 rounded-2xl px-4 text-left font-medium ${tab === v ? "bg-brand/8 text-brand" : "text-muted hover:text-brand"}`}><Icon name={icon} />{text}</button>)}</nav>
        <div className="mt-auto rounded-3xl bg-blush/60 p-5">
          {me ? <><p className="display text-3xl font-semibold text-brand">{left}</p><p className="text-sm">try-ons left{credits ? `, ${credits} of them bought` : " today"}</p><Link href="/credits" className="link mt-2 inline-block text-sm">Get more</Link></> : <><p className="mb-3 text-sm">Add one photo and see any outfit on you.</p><button className="btn w-full" onClick={() => setPanel("auth")}>Sign up</button></>}
        </div>
      </aside>

      <main className={`mx-auto w-full min-w-0 max-w-[80rem] px-5 pt-6 lg:px-10 lg:pt-9 ${at === "mirror" ? "flex h-[calc(100dvh-5.5rem-env(safe-area-inset-bottom))] min-h-[40rem] flex-col pb-3 lg:h-dvh lg:pb-6" : at === "piece" ? "pb-52 lg:pb-14" : "pb-36 lg:pb-14"}`}>
        {demo && <p className="mb-4 rounded-2xl bg-blush px-4 py-2 text-sm">Demo mode: looks are placeholders until the AI is connected.</p>}
        {note && at !== "look" && at !== "looks" && at !== "studio" && <p className="rise mb-4 rounded-2xl bg-white px-4 py-3 text-sm shadow-soft">{note}</p>}
        {error && !panel && <div className="mb-4"><Alert>{error} <button className="underline underline-offset-3" onClick={() => setError("")}>Dismiss</button></Alert></div>}

        {(at === "home" || at === "closet" || at === "brands" || at === "brand") && <ShopNav at={at} kinds={kinds} go={go} />}
        {at === "home" && <Home name={me?.name.split(" ")[0] ?? null} pieces={first} shops={shops} looks={looks} liked={mine} {...act} onShop={openList} start={first.length ? day % first.length : 0} photo={photo?.url ?? null} left={left} signedIn={!!me} onPhotos={openPhotos} onAsk={(q) => void say(q)} />}
        {at === "closet" && <Listing {...listing} />}
        {at === "brands" && <Brands shops={shops} go={go} />}
        {at === "brand" && shop && <BrandPage key={shop.slug} s={shop} onBack={back("brands")} {...listing} />}
        {at === "mine" && <Mine mine={mine} looks={looks} signedIn={!!me} onEmpty={() => void emptyWardrobe()} {...act} />}
        {at === "piece" && shown && <PieceView key={shown.id} p={shown} likes={likes} onLike={like} more={first.filter((p) => p.category === shown.category && p.brandSlug !== shown.brandSlug).slice(0, 12)} same={[...known.values()].filter((p) => p.brandSlug === shown.brandSlug && p.id !== shown.id).slice(0, 12)} busy={!!busy} adding={!!base} sized={sized} mirror={three} go={go} onBack={back("closet")} onTry={tryOn} onSize={openSize} />}
        {at === "looks" && <Looks looks={looks} go={go} onHeart={heart} onAdd={addPiece} />}
        {at === "look" && <LookView key={look?.id ?? "new"} look={look} before={(look ? photos.find((p) => p.id === look.photo)?.url : before) ?? null} fresh={lookId === "new"} waiting={busy} cancel={<CancelTry hold={hold} onError={setError} className="btn btn-quiet !bg-white" />} go={go} onBack={back("looks")} onHeart={heart} onAdd={addPiece} onGone={gone} onLink={linked} />}
        {at === "stylist" && <Stylist chat={chat} busy={thinking} error={chatError} likes={likes} onSay={(q) => void say(q)} onNew={() => { setChat([]); setChatError(""); }} onLike={like} onTry={tryOn} go={go} onBack={back("home")} />}
        {at === "style" && <Board mine={mine} all={[...known.values()]} photo={photo?.url ?? null} busy={!!busy} left={left} signedIn={!!me} onTry={tryOn} onPhotos={openPhotos} onBack={back("mine")} onBrowse={() => go("closet")} />}
        {at === "studio" && look && <Studio key={look.id} look={look} left={left} onLeft={setLeft} onBack={() => { void load().catch(() => {}); back("looks")(); }} />}
        {at === "profile" && <Profile name={me?.name ?? null} photo={photo?.url ?? null} photos={photos.length} sized={sized} onPhotos={openPhotos} onSize={openSize} onSignUp={() => setPanel("auth")} />}

        {at === "mirror" && <Mirror mine={mine} all={[...known.values()]} worn={worn} setWorn={setWorn} adding={!!base} before={before} done={done} busy={!!busy} calm={calm} photo={photo?.url ?? null} cancel={<CancelTry hold={hold} onError={setError} className="btn btn-quiet pointer-events-auto !bg-white !px-4" />} onTry={tryOn} onChange={() => setDone(null)} onPhotos={openPhotos} go={go} />}
      </main>

      {at !== "look" && at !== "studio" && at !== "mirror" && (busy || (done && !looks.find((l) => l.id === done.id)?.saved && lookId !== done.id)) && <div className={`pointer-events-none fixed inset-x-0 z-20 flex justify-center px-4 lg:bottom-8 lg:left-62 ${at === "piece" ? "bottom-44" : "bottom-28"}`}>
        <div className="rise pointer-events-auto flex items-center gap-1 rounded-full bg-night py-1 pl-2 pr-1 text-sm text-white shadow-xl"><button className="flex min-h-11 items-center gap-3 px-3 font-medium" onClick={() => go("look", busy ? "new" : done!.id)}><Icon name="sparkle" size={18} />{busy ? "Dressing you…" : "Your look is ready. Open it"}</button>{busy && <CancelTry hold={hold} onError={setError} className="min-h-11 rounded-full px-4 font-medium underline underline-offset-3" />}{!busy && <button className="grid h-11 w-11 place-items-center rounded-full text-xl hover:bg-white/10" aria-label="Dismiss" onClick={() => setDone(null)}>×</button>}</div>
      </div>}

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-10 rounded-t-3xl border-t border-line/60 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-5px_20px_-5px_rgb(60_10_10/.12)] backdrop-blur-sm lg:hidden">
        <ul className="mx-auto flex h-20 max-w-md items-center justify-around px-2">{tabs.map(([v, icon, text]) => <li key={v}><button onClick={() => go(v)} aria-current={tab === v ? "page" : undefined} className={`grid w-16 justify-items-center gap-1 text-xs font-medium ${tab === v ? "text-brand" : "text-muted"}`}><span className={`grid h-10 w-12 place-items-center rounded-3xl ${tab === v ? "bg-brand/8" : ""}`}><Icon name={icon} /></span>{text}</button></li>)}</ul>
      </nav>

      <Dialog open={panel === "auth"} onClose={close} label="Create your wardrobe"><AuthForm onDone={() => { /* A full load, so the page comes back signed in. */ // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        location.assign(`/tryon?${new URLSearchParams({ view: at, ...(([waiting.current].flat()[0] ?? shown) && { piece: ([waiting.current].flat()[0] ?? shown)!.id }), add: "1" })}`); }} /></Dialog>
      <Dialog open={panel === "photos"} onClose={close} label="Your photos" className="!w-[min(40rem,calc(100vw-2rem))]">
        <h2 className="mb-1 text-2xl">Your photos</h2><p className="mb-4 text-muted">Stand facing the camera, alone, in good light, with your whole body in view. Only you can see these.</p>
        <Alert>{error}</Alert>
        {photo && photo.tips.length > 0 && <p className="mt-2 rounded-2xl bg-blush/60 px-4 py-2">{photo.tips[0]} You can still use it.</p>}
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <li>{film ? <button disabled={uploading} onClick={() => setFilming(true)} className="grid aspect-[3/4] w-full place-content-center justify-items-center gap-2 rounded-3xl bg-brand p-2 text-center text-sm font-medium text-white hover:bg-brand-dark"><Icon name="scan" size={28} />{uploading ? "Checking…" : "Use the camera"}</button>
            : <label className="grid aspect-[3/4] place-content-center justify-items-center gap-2 rounded-3xl bg-brand p-2 text-center text-sm font-medium text-white hover:bg-brand-dark has-focus-visible:outline-2"><Icon name="scan" size={28} />{uploading ? "Checking…" : "Take a photo"}<input type="file" accept="image/*" capture="environment" className="sr-only" disabled={uploading} onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} /></label>}</li>
          <li><label className="grid aspect-[3/4] place-content-center justify-items-center gap-2 rounded-3xl border-2 border-dashed border-brand/40 p-2 text-center text-sm font-medium text-brand hover:bg-cream has-focus-visible:outline-2"><Icon name="plus" size={28} />{uploading ? "Checking…" : "Choose a photo"}<input type="file" accept={PHOTO_TYPES} className="sr-only" disabled={uploading} onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} /></label></li>
          {photos.map((p, i) => <li key={p.id}>
            <button onClick={() => { setPhoto(p); setBase(null); setDone(null); setPanel(""); const w = waiting.current; waiting.current = null; if (w) void start(w, p, null, credits); }} aria-label={`Use photo ${i + 1}`} aria-pressed={p.id === photo?.id} className={`block w-full overflow-hidden rounded-3xl ring-3 ${p.id === photo?.id ? "ring-brand" : "ring-transparent"}`}><Pic src={p.url} className="aspect-[3/4] w-full" /></button>
            <button onClick={() => removePhoto(p)} className="mt-1 min-h-9 w-full text-sm text-muted underline underline-offset-3">Delete</button>
          </li>)}
        </ul>
      </Dialog>
      {filming && <Camera onClose={() => setFilming(false)} onPhoto={(f) => { setFilming(false); void upload(f); }} />}
      <Dialog open={panel === "size"} onClose={close} label="Find your size">
        <SizeForm value={me?.measurements ?? null} onSaved={() => { /* Sizes are worked out on the server, for every piece. */ window.location.reload(); }} />
      </Dialog>
    </div>
  );
}
