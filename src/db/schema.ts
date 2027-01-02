import { boolean, datetime, index, int, json, mysqlTable, text, uniqueIndex, varchar } from "drizzle-orm/mysql-core";
import type { Design } from "@/lib/layers";
import type { SizeRow } from "@/lib/size";

const id = () => int("id").autoincrement().primaryKey();
const publicId = () => varchar("public_id", { length: 32 }).notNull();
const created = () => datetime("created_at").notNull().$defaultFn(() => new Date());

export type Measurements = { bust?: number; waist?: number; hip?: number };
export type PhotoCheck = { tips: string[] };

/** One login for everyone. A person becomes a brand owner by creating a brand. */
export const users = mysqlTable("users", {
  id: id(),
  email: varchar("email", { length: 190 }).notNull(),
  password: varchar("password", { length: 100 }).notNull(),
  name: varchar("name", { length: 80 }).notNull(),
  isAdmin: boolean("is_admin").notNull().default(false),
  /** Raised on password reset, which signs out every existing session. */
  sessionVersion: int("session_version").notNull().default(1),
  /** When the person agreed to photo processing and confirmed they are 18 or older. */
  consentAt: datetime("consent_at"),
  measurements: json("measurements").$type<Measurements>(),
  /** Try-ons this shopper has bought. Used after the day's free ones; they do not expire. */
  credits: int("credits").notNull().default(0),
  createdAt: created(),
}, (t) => [uniqueIndex("users_email").on(t.email)]);

export const resets = mysqlTable("password_resets", {
  id: id(),
  userId: int("user_id").notNull(),
  tokenHash: varchar("token_hash", { length: 64 }).notNull(),
  expiresAt: datetime("expires_at").notNull(),
}, (t) => [uniqueIndex("resets_token").on(t.tokenHash)]);

export const brands = mysqlTable("brands", {
  id: id(),
  ownerId: int("owner_id").notNull(),
  name: varchar("name", { length: 80 }).notNull(),
  slug: varchar("slug", { length: 80 }).notNull(),
  website: varchar("website", { length: 255 }),
  /** Digits with country code. Sellers without a website take orders on WhatsApp. */
  whatsapp: varchar("whatsapp", { length: 15 }),
  about: varchar("about", { length: 200 }),
  /** Prepaid money for Buy-press fees, extra try-ons and featured spots, in paise. May dip below zero by a small allowance. */
  wallet: int("wallet").notNull().default(0),
  /** Extra try-ons bought from the wallet. Used once the plan's own try-ons run out; they do not expire. */
  bonusTryons: int("bonus_tryons").notNull().default(0),
  /** pending | approved | suspended. Only approved brands appear in the public wardrobe. */
  status: varchar("status", { length: 12 }).notNull().default("pending"),
  inWardrobe: boolean("in_wardrobe").notNull().default(true),
  /** Sites allowed to show the Try on pop-up. */
  domains: json("domains").$type<string[]>().notNull(),
  sizeChart: json("size_chart").$type<SizeRow[]>().notNull(),
  plan: varchar("plan", { length: 12 }).notNull().default("trial"),
  /** trial | active | past_due | cancelled | house (billed outside the platform; quota resets monthly) | month (paid for one month, does not renew) */
  billing: varchar("billing", { length: 12 }).notNull().default("trial"),
  periodStart: datetime("period_start").notNull(),
  periodEnd: datetime("period_end").notNull(),
  subscriptionId: varchar("subscription_id", { length: 60 }),
  createdAt: created(),
}, (t) => [uniqueIndex("brands_slug").on(t.slug), uniqueIndex("brands_owner").on(t.ownerId)]);

export const apiKeys = mysqlTable("api_keys", {
  id: id(),
  brandId: int("brand_id").notNull(),
  kind: varchar("kind", { length: 6 }).notNull(), // secret | public
  hash: varchar("hash", { length: 64 }).notNull(),
  /** Whole key for public keys, first characters for secret ones. */
  display: varchar("display", { length: 60 }).notNull(),
  lastUsedAt: datetime("last_used_at"),
  createdAt: created(),
}, (t) => [uniqueIndex("keys_hash").on(t.hash), index("keys_brand").on(t.brandId)]);

export const garments = mysqlTable("garments", {
  id: id(),
  publicId: publicId(),
  brandId: int("brand_id").notNull(),
  /** The brand's own product code. Cleared on delete so it can be used again. */
  sku: varchar("sku", { length: 100 }),
  title: varchar("title", { length: 200 }).notNull(),
  category: varchar("category", { length: 8 }).notNull(), // full | top | bottom
  tags: varchar("tags", { length: 300 }).notNull().default(""),
  /** In paise. */
  price: int("price"),
  productUrl: varchar("product_url", { length: 500 }),
  image: varchar("image", { length: 60 }).notNull(),
  status: varchar("status", { length: 8 }).notNull().default("active"), // active | hidden | deleted
  /** What the product looks like, read once from its photo by AI and given to every try-on. Cleared when the photo changes. */
  brief: varchar("brief", { length: 900 }),
  /** While this is in the future the piece is shown first, marked Featured. */
  featuredUntil: datetime("featured_until"),
  createdAt: created(),
}, (t) => [uniqueIndex("garments_public").on(t.publicId), uniqueIndex("garments_sku").on(t.brandId, t.sku), index("garments_status").on(t.status, t.brandId)]);

export const photos = mysqlTable("photos", {
  id: id(),
  publicId: publicId(),
  userId: int("user_id").notNull(),
  file: varchar("file", { length: 60 }).notNull(),
  check: json("photo_check").$type<PhotoCheck>().notNull(),
  createdAt: created(),
}, (t) => [uniqueIndex("photos_public").on(t.publicId), index("photos_user").on(t.userId)]);

export const tryons = mysqlTable("tryons", {
  id: id(),
  publicId: publicId(),
  brandId: int("brand_id").notNull(),
  garmentId: int("garment_id").notNull(),
  source: varchar("source", { length: 8 }).notNull(), // wardrobe | widget | api | edit (an AI change to the look in baseId)
  userId: int("user_id"),
  guestId: varchar("guest_id", { length: 32 }),
  photoId: int("photo_id"),
  /** Set when this piece was added on top of an earlier look. */
  baseId: int("base_id"),
  ip: varchar("ip", { length: 64 }),
  status: varchar("status", { length: 12 }).notNull().default("processing"), // processing | completed | failed | deleted
  result: varchar("result", { length: 60 }),
  error: text("error"),
  saved: boolean("saved").notNull().default(false),
  /** A placeholder made without the AI, so it is never shown again in place of a real look. */
  demo: boolean("demo").notNull().default(false),
  /** Set while the shopper shares this look on a public page. */
  shareId: varchar("share_id", { length: 20 }),
  shareViews: int("share_views").notNull().default(0),
  /** Ids of the other pieces worn in the same picture: shoes, jewellery and so on. One try-on, however many pieces. */
  extras: json("extras").$type<number[]>(),
  /** How the shopper asked for pieces to be worn, by garment id: { "12": "left" }. */
  ways: json("ways").$type<Record<string, string>>(),
  /**
   * What paid for it when it was not the plan, so it can be given back: credit (bought by the shopper; counts toward neither
   * their free try-ons nor the brand's plan) | bonus (one of the seller's extra try-ons).
   */
  fund: varchar("fund", { length: 6 }).notNull().default(""),
  /** When the paid drawing began. Until then it can be cancelled at no cost to anyone. */
  drawingAt: datetime("drawing_at"),
  /** How the shopper has arranged this look in the editor. */
  layers: json("layers").$type<Design>(),
  createdAt: created(),
}, (t) => [uniqueIndex("tryons_public").on(t.publicId), index("tryons_brand").on(t.brandId, t.createdAt), index("tryons_user").on(t.userId, t.createdAt), index("tryons_guest").on(t.guestId, t.createdAt), index("tryons_created").on(t.createdAt), index("tryons_base").on(t.baseId), uniqueIndex("tryons_share").on(t.shareId)]);

/** A shopper pressing "Buy": what a brand is paying for, so it is on their dashboard. */
export const clicks = mysqlTable("clicks", {
  id: id(),
  brandId: int("brand_id").notNull(),
  garmentId: int("garment_id").notNull(),
  /** wardrobe | share (from a look someone shared) */
  source: varchar("source", { length: 8 }).notNull().default("wardrobe"),
  /** What the seller was charged for this press, in paise. */
  fee: int("fee").notNull().default(0),
  /** Who pressed, scrambled, so the same shopper is not charged for twice in a day. */
  visitor: varchar("visitor", { length: 16 }),
  createdAt: created(),
}, (t) => [index("clicks_brand").on(t.brandId, t.createdAt), index("clicks_seen").on(t.brandId, t.visitor, t.createdAt)]);

/** Every movement of money in a seller's wallet, except single Buy-press fees, which are on the clicks. */
export const ledger = mysqlTable("ledger", {
  id: id(),
  brandId: int("brand_id").notNull(),
  kind: varchar("kind", { length: 8 }).notNull(), // money | tryons | feature
  /** In paise. Money in is positive. */
  amount: int("amount").notNull(),
  note: varchar("note", { length: 200 }).notNull(),
  /** The payment this came from, so it can never be added twice. */
  ref: varchar("ref", { length: 60 }),
  createdAt: created(),
}, (t) => [index("ledger_brand").on(t.brandId, t.createdAt), uniqueIndex("ledger_ref").on(t.ref)]);

/** One-time payments that are not wallet money: a shopper's try-ons, or one month of a seller's plan. */
export const payments = mysqlTable("payments", {
  id: id(),
  /** The Razorpay order, so nothing can be given twice for one payment. */
  ref: varchar("ref", { length: 60 }).notNull(),
  kind: varchar("kind", { length: 8 }).notNull(), // credits | month
  userId: int("user_id"),
  brandId: int("brand_id"),
  /** What was paid, in paise, GST included. */
  amount: int("amount").notNull(),
  note: varchar("note", { length: 200 }).notNull(),
  createdAt: created(),
}, (t) => [uniqueIndex("payments_ref").on(t.ref), index("payments_user").on(t.userId), index("payments_brand").on(t.brandId)]);

/** Pieces a shopper saved for later. */
export const likes = mysqlTable("likes", {
  id: id(),
  userId: int("user_id").notNull(),
  garmentId: int("garment_id").notNull(),
  createdAt: created(),
}, (t) => [uniqueIndex("likes_one").on(t.userId, t.garmentId), index("likes_garment").on(t.garmentId)]);

export type User = typeof users.$inferSelect;
export type Brand = typeof brands.$inferSelect;
export type Garment = typeof garments.$inferSelect;
export type Tryon = typeof tryons.$inferSelect;
