import { sql } from "drizzle-orm";
import { check, customType, doublePrecision, index, integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";

// A timestamptz column that the code sees as an ISO string, the same shape the parsers and core models use.
const isoTimestamp = customType<{ data: string; driverData: Date | string }>({
  dataType: () => "timestamp with time zone",
  toDriver: (value) => value,
  fromDriver: (value) => new Date(value).toISOString().replace(".000Z", "Z"),
});

const timestampNow = (name: string) => isoTimestamp(name).notNull().default(sql`now()`);

// Every raw payload is kept so a parser fix can re-read old captures without reopening 1688.
// Orders are stored with the buyer's contact fields already removed (redactOrderPayload).
export const rawPayloads = pgTable(
  "raw_payloads",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    type: text("type", { enum: ["order", "snapshot"] }).notNull(),
    // orderId for an order, productId for a snapshot.
    externalId: text("external_id").notNull(),
    rawJson: text("raw_json").notNull(),
    pageUrl: text("page_url").notNull(),
    receivedAt: isoTimestamp("received_at").notNull(),
  },
  (table) => [uniqueIndex("raw_payloads_type_external_id").on(table.type, table.externalId)],
);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  displayName: text("display_name").notNull(),
  role: text("role", { enum: ["manager", "staff"] }).notNull(),
  status: text("status", { enum: ["active", "disabled"] }).notNull().default("active"),
  // Null until the person sets a password from the invite link. scrypt hash, never the password.
  passwordHash: text("password_hash"),
  createdAt: timestampNow("created_at"),
  lastSignInAt: isoTimestamp("last_sign_in_at"),
});

export const orders = pgTable("orders", {
  orderId: text("order_id").primaryKey(),
  sellerName: text("seller_name"),
  createdAt: isoTimestamp("created_at").notNull(),
  paidAt: isoTimestamp("paid_at").notNull(),
  trackingNumber: text("tracking_number"),
  shippingFeeFen: integer("shipping_fee_fen").notNull(),
  discountFen: integer("discount_fen").notNull(),
  totalPaidFen: integer("total_paid_fen").notNull(),
  // JSON: { missingFields: string[] } from the last parse.
  unreadableFieldsJson: text("unreadable_fields_json").notNull().default("[]"),
  // Fields the user owns: a re-import never touches these.
  exchangeRate: doublePrecision("exchange_rate"),
  warehouseFeeVnd: integer("warehouse_fee_vnd"),
  weightGrams: integer("weight_grams"),
  notes: text("notes"),
  // Shared workspace: who first imported, who changed it last, and a version for edit-conflict checks.
  importedBy: uuid("imported_by").references(() => users.id, { onDelete: "set null" }),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestampNow("updated_at"),
  version: integer("version").notNull().default(1),
});

export const orderLines = pgTable("order_lines", {
  lineId: text("line_id").primaryKey(),
  orderId: text("order_id").notNull(),
  position: integer("position").notNull(),
  productId: text("product_id").notNull(),
  name: text("name").notNull(),
  variant: text("variant").notNull(),
  unitPriceFen: integer("unit_price_fen").notNull(),
  lineTotalFen: integer("line_total_fen").notNull(),
  quantity: integer("quantity").notNull(),
  imageUrl: text("image_url").notNull(),
  // Translations: written by the translator, kept across re-imports.
  nameVi: text("name_vi"),
  variantVi: text("variant_vi"),
});

export const products = pgTable("products", {
  productId: text("product_id").primaryKey(),
  name: text("name").notNull(),
  unit: text("unit").notNull(),
  minQuantity: integer("min_quantity").notNull(),
  attributesJson: text("attributes_json").notNull(),
  priceTiersJson: text("price_tiers_json").notNull(),
  imagesJson: text("images_json").notNull(),
  categoryIdsJson: text("category_ids_json").notNull(),
  snapshotStatus: text("snapshot_status", { enum: ["found", "missing"] }).notNull(),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

// Session ids, invite tokens and extension tokens are random values; only their SHA-256 hash is stored.
export const sessions = pgTable("sessions", {
  idHash: text("id_hash").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestampNow("created_at"),
  lastSeenAt: timestampNow("last_seen_at"),
  expiresAt: isoTimestamp("expires_at").notNull(),
});

export const invites = pgTable("invites", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  purpose: text("purpose", { enum: ["invite", "reset"] }).notNull(),
  expiresAt: isoTimestamp("expires_at").notNull(),
  usedAt: isoTimestamp("used_at"),
});

// One token per user; creating a new one replaces the old.
export const extensionTokens = pgTable("extension_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  hint: text("hint").notNull(),
  createdAt: timestampNow("created_at"),
  lastUsedAt: isoTimestamp("last_used_at"),
  revokedAt: isoTimestamp("revoked_at"),
});

// Same shape as extension_tokens, but a separate table: a token for the AI client (MCP) must never work for ingest.
export const mcpTokens = pgTable("mcp_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  hint: text("hint").notNull(),
  createdAt: timestampNow("created_at"),
  lastUsedAt: isoTimestamp("last_used_at"),
  revokedAt: isoTimestamp("revoked_at"),
});

// The two SEO attributes of a product, written by the AI client or edited by a person.
// No foreign key to products: a re-import of an order must never reach this table.
export const productSeo = pgTable("product_seo", {
  productId: text("product_id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  createdAt: timestampNow("created_at"),
  updatedAt: timestampNow("updated_at"),
});

// A single row (id = 1): the shop has one snapshot loop at a time.
export const snapshotLock = pgTable(
  "snapshot_lock",
  {
    id: integer("id").primaryKey().default(1),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    acquiredAt: timestampNow("acquired_at"),
    expiresAt: isoTimestamp("expires_at").notNull(),
  },
  () => [check("snapshot_lock_single_row", sql`id = 1`)],
);

// `key` is a hash of the email or the IP, so no address or email is stored here.
export const signInAttempts = pgTable(
  "sign_in_attempts",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    key: text("key").notNull(),
    attemptedAt: isoTimestamp("attempted_at").notNull(),
  },
  (table) => [index("sign_in_attempts_key_attempted_at").on(table.key, table.attemptedAt)],
);
