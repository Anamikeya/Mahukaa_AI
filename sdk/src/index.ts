/** Server-side client for the Mahukaa AI API. Uses your secret key, so never ship it to a browser. */

export type Category = "full" | "top" | "bottom" | "shoes" | "jewel" | "extra";
export type Garment = { id: string; sku: string; title: string; category: Category; tags: string[]; price: number | null; product_url: string | null; image_url: string; status: "active" | "hidden" };
export type GarmentInput = {
  /** Your own product code. Sending the same SKU again updates that item. */
  sku: string;
  title: string;
  /** full: dress, set or outfit. Default "full". */
  category?: Category;
  /** Rupees. */
  price?: number | null;
  /** Where "Buy" takes the shopper. */
  product_url?: string | null;
  tags?: string[];
  /** A public https link to the product photo. */
  image_url?: string;
  /** Or the photo itself. */
  image?: Uint8Array;
};
export type GarmentPatch = Partial<GarmentInput> & { status?: "active" | "hidden" };
export type Tryon = { id: string; status: "processing" | "completed" | "failed"; /** Works for 1 to 2 hours. Fetch the try-on again for a fresh link. */ image_url: string | null; error: string | null };
export type TryonInput = {
  /** Garment id or your SKU. */
  garment: string;
  /** JPG, PNG or WebP, up to 10 MB. */
  personImage: Uint8Array;
  /** Confirms that the shopper is 18 or older and agreed to their photo being processed. */
  consent: true;
};
export type Usage = { plan: string; active: boolean; period_start: string; tryons: { used: number; limit: number }; clothes: { used: number; limit: number } };

export class MahukaaError extends Error {
  constructor(message: string, readonly code: string, readonly status: number) { super(message); this.name = "MahukaaError"; }
}
export type Options = { apiKey: string; baseUrl?: string; fetch?: typeof fetch };

function base64(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class Mahukaa {
  readonly #key: string; readonly #base: string; readonly #fetch: typeof fetch;
  constructor({ apiKey, baseUrl = "https://ai.mahukaa.com", fetch: f = fetch }: Options) {
    if (!apiKey?.startsWith("mk_sk_")) throw new Error("Mahukaa needs your secret API key (it starts with mk_sk_).");
    if (typeof document !== "undefined") throw new Error("The secret key must stay on your server. In the browser, use @mahukaa/tryon/widget.");
    this.#key = apiKey; this.#base = baseUrl.replace(/\/$/, ""); this.#fetch = f;
  }
  async #call<T>(method: string, path: string, body?: unknown): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      let r: Response;
      try {
        r = await this.#fetch(`${this.#base}/api/v1${path}`, { method, headers: { Authorization: `Bearer ${this.#key}`, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
      } catch (e) { throw new MahukaaError(`Could not reach Mahukaa AI: ${(e as Error).message}`, "network", 0); }
      const j = (await r.json().catch(() => null)) as (T & { error?: { code: string; message: string } | string | null }) | null;
      if (r.ok && j) return j;
      const err = j && typeof j.error === "object" ? j.error : null;
      // A short burst over the limit is worth waiting out. The daily limit is not.
      if (err?.code === "rate_limited" && attempt < 3) { await wait(2000 * 2 ** attempt); continue; }
      throw new MahukaaError(err?.message ?? `Request failed (${r.status})`, err?.code ?? "unknown", r.status);
    }
  }
  readonly garments = {
    /** Adds an item, or updates it when the SKU already exists. */
    upsert: ({ image, ...g }: GarmentInput) => this.#call<Garment>("POST", "/garments", { ...g, ...(image && { image_base64: base64(image) }) }),
    list: (o: { limit?: number; offset?: number } = {}) => this.#call<{ data: Garment[]; total: number }>("GET", `/garments?limit=${o.limit ?? 50}&offset=${o.offset ?? 0}`),
    get: (idOrSku: string) => this.#call<Garment>("GET", `/garments/${encodeURIComponent(idOrSku)}`),
    update: (idOrSku: string, { image, ...g }: GarmentPatch) => this.#call<Garment>("PATCH", `/garments/${encodeURIComponent(idOrSku)}`, { ...g, ...(image && { image_base64: base64(image) }) }),
    delete: (idOrSku: string) => this.#call<{ deleted: true }>("DELETE", `/garments/${encodeURIComponent(idOrSku)}`),
  };
  readonly tryons = {
    /** Starts a try-on and returns at once. */
    create: (i: TryonInput) => this.#call<Tryon>("POST", "/tryons", { garment: i.garment, person_image_base64: base64(i.personImage), consent: i.consent }),
    get: (id: string) => this.#call<Tryon>("GET", `/tryons/${encodeURIComponent(id)}`),
    delete: (id: string) => this.#call<{ deleted: true }>("DELETE", `/tryons/${encodeURIComponent(id)}`),
    /** Starts a try-on and waits for the image, usually 10 to 30 seconds. Throws if it fails. */
    run: async (i: TryonInput, o: { timeoutMs?: number } = {}): Promise<Tryon & { image_url: string }> => {
      const end = Date.now() + (o.timeoutMs ?? 180_000);
      let t = await this.tryons.create(i);
      while (t.status === "processing") {
        if (Date.now() > end) throw new MahukaaError("The try-on took too long.", "timeout", 0);
        await wait(2000);
        t = await this.tryons.get(t.id);
      }
      if (t.status !== "completed" || !t.image_url) throw new MahukaaError(t.error ?? "The try-on failed.", "tryon_failed", 422);
      return t as Tryon & { image_url: string };
    },
  };
  usage = () => this.#call<Usage>("GET", "/usage");
}
export default Mahukaa;
