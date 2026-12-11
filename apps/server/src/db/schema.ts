import { integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

// Every raw payload is kept so a parser fix can re-read old captures without reopening 1688.
export const rawPayloads = sqliteTable(
  "raw_payloads",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    type: text("type", { enum: ["order", "snapshot"] }).notNull(),
    // orderId for an order, productId for a snapshot.
    externalId: text("external_id").notNull(),
    rawJson: text("raw_json").notNull(),
    pageUrl: text("page_url").notNull(),
    receivedAt: text("received_at").notNull(),
  },
  (table) => [uniqueIndex("raw_payloads_type_external_id").on(table.type, table.externalId)],
);

export const orders = sqliteTable("orders", {
  orderId: text("order_id").primaryKey(),
  sellerName: text("seller_name"),
  createdAt: text("created_at").notNull(),
  paidAt: text("paid_at").notNull(),
  trackingNumber: text("tracking_number"),
  shippingFeeFen: integer("shipping_fee_fen").notNull(),
  discountFen: integer("discount_fen").notNull(),
  totalPaidFen: integer("total_paid_fen").notNull(),
  // JSON: { missingFields: string[] } from the last parse.
  unreadableFieldsJson: text("unreadable_fields_json").notNull().default("[]"),
  // Fields the user owns: a re-import never touches these.
  exchangeRate: real("exchange_rate"),
  warehouseFeeVnd: integer("warehouse_fee_vnd"),
  weightGrams: integer("weight_grams"),
  notes: text("notes"),
});

export const orderLines = sqliteTable("order_lines", {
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

export const products = sqliteTable("products", {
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

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
