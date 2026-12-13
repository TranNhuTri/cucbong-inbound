import type { Order, OrderInputs, Product } from "@cucbong/core";
import { and, asc, desc, eq, inArray, notInArray, sql } from "drizzle-orm";
import type { Database } from "./database";
import { orderLines, orders, products, rawPayloads, settings } from "./schema";

export interface LineTranslation {
  lineId: string;
  nameVi: string;
  variantVi: string;
}

export interface StoredOrder {
  order: Order;
  products: Product[];
  unreadableFields: string[];
  inputs: OrderInputs;
  translations: Record<string, { nameVi: string | null; variantVi: string | null }>;
}

export interface OrderSummary {
  orderId: string;
  paidAt: string;
  lineCount: number;
  totalPaidFen: number;
}

export interface RawPayloadInput {
  type: "order" | "snapshot";
  externalId: string;
  rawData: unknown;
  pageUrl: string;
  receivedAt: string;
}

function toProduct(row: typeof products.$inferSelect): Product {
  return {
    productId: row.productId,
    name: row.name,
    unit: row.unit,
    minQuantity: row.minQuantity,
    attributes: JSON.parse(row.attributesJson),
    priceTiers: JSON.parse(row.priceTiersJson),
    images: JSON.parse(row.imagesJson),
    categoryIds: JSON.parse(row.categoryIdsJson),
    snapshotStatus: row.snapshotStatus,
  };
}

function toProductRow(product: Product): typeof products.$inferInsert {
  return {
    productId: product.productId,
    name: product.name,
    unit: product.unit,
    minQuantity: product.minQuantity,
    attributesJson: JSON.stringify(product.attributes),
    priceTiersJson: JSON.stringify(product.priceTiers),
    imagesJson: JSON.stringify(product.images),
    categoryIdsJson: JSON.stringify(product.categoryIds),
    snapshotStatus: product.snapshotStatus,
  };
}

// Routes and services use this and never touch Drizzle directly.
export function createRepository(db: Database) {
  return {
    async saveRawPayload(input: RawPayloadInput): Promise<void> {
      const row = {
        type: input.type,
        externalId: input.externalId,
        rawJson: JSON.stringify(input.rawData),
        pageUrl: input.pageUrl,
        receivedAt: input.receivedAt,
      };
      await db
        .insert(rawPayloads)
        .values(row)
        .onConflictDoUpdate({ target: [rawPayloads.type, rawPayloads.externalId], set: row });
    },

    async getRawPayload(type: "order" | "snapshot", externalId: string): Promise<unknown> {
      const row = await db.query.rawPayloads.findFirst({
        where: (table, { and, eq: equals }) => and(equals(table.type, type), equals(table.externalId, externalId)),
      });
      return row ? JSON.parse(row.rawJson) : undefined;
    },

    // Re-import: parsed fields are replaced, fields the user owns and translations are kept.
    async saveOrder(order: Order, unreadableFields: string[]): Promise<void> {
      const parsed = {
        sellerName: order.sellerName ?? null,
        createdAt: order.createdAt,
        paidAt: order.paidAt,
        trackingNumber: order.trackingNumber ?? null,
        shippingFeeFen: order.shippingFeeFen,
        discountFen: order.discountFen,
        totalPaidFen: order.totalPaidFen,
        unreadableFieldsJson: JSON.stringify(unreadableFields),
      };
      await db.insert(orders).values({ orderId: order.orderId, ...parsed }).onConflictDoUpdate({ target: orders.orderId, set: parsed });

      const lineIds = order.lines.map((line) => line.lineId);
      await db.delete(orderLines).where(sql`${orderLines.orderId} = ${order.orderId} and ${notInArray(orderLines.lineId, lineIds)}`);
      for (const [position, line] of order.lines.entries()) {
        const parsedLine = {
          orderId: order.orderId,
          position,
          productId: line.productId,
          name: line.name,
          variant: line.variant,
          unitPriceFen: line.unitPriceFen,
          lineTotalFen: line.lineTotalFen,
          quantity: line.quantity,
          imageUrl: line.imageUrl,
        };
        await db.insert(orderLines).values({ lineId: line.lineId, ...parsedLine }).onConflictDoUpdate({ target: orderLines.lineId, set: parsedLine });
      }
    },

    // A "missing" product never replaces one that already has a snapshot.
    async saveProducts(items: Product[]): Promise<void> {
      for (const product of items) {
        const row = toProductRow(product);
        if (product.snapshotStatus === "found") {
          await db.insert(products).values(row).onConflictDoUpdate({ target: products.productId, set: row });
        } else {
          await db.insert(products).values(row).onConflictDoNothing();
        }
      }
    },

    async getProduct(productId: string): Promise<Product | undefined> {
      const row = await db.query.products.findFirst({ where: eq(products.productId, productId) });
      return row ? toProduct(row) : undefined;
    },

    async listOrders(): Promise<OrderSummary[]> {
      const rows = await db
        .select({
          orderId: orders.orderId,
          paidAt: orders.paidAt,
          totalPaidFen: orders.totalPaidFen,
          // Written out in full: drizzle drops the table name from columns in a select, which made every order count all lines.
          lineCount: sql<number>`(select count(*) from order_lines where order_lines.order_id = orders.order_id)`,
        })
        .from(orders)
        .orderBy(desc(orders.paidAt));
      return rows.map((row) => ({ ...row, lineCount: Number(row.lineCount) }));
    },

    // Image of the first line of every order, by orderId.
    async getFirstImageUrls(): Promise<Record<string, string>> {
      const rows = await db.select({ orderId: orderLines.orderId, imageUrl: orderLines.imageUrl }).from(orderLines).where(eq(orderLines.position, 0));
      return Object.fromEntries(rows.map((row) => [row.orderId, row.imageUrl]));
    },

    async getOrder(orderId: string): Promise<StoredOrder | undefined> {
      const row = await db.query.orders.findFirst({ where: eq(orders.orderId, orderId) });
      if (!row) return undefined;
      const lineRows = await db.select().from(orderLines).where(eq(orderLines.orderId, orderId)).orderBy(asc(orderLines.position));
      const productRows = lineRows.length
        ? await db.select().from(products).where(inArray(products.productId, lineRows.map((line) => line.productId)))
        : [];
      const order: Order = {
        orderId: row.orderId,
        ...(row.sellerName ? { sellerName: row.sellerName } : {}),
        createdAt: row.createdAt,
        paidAt: row.paidAt,
        ...(row.trackingNumber ? { trackingNumber: row.trackingNumber } : {}),
        shippingFeeFen: row.shippingFeeFen,
        discountFen: row.discountFen,
        totalPaidFen: row.totalPaidFen,
        lines: lineRows.map((line) => ({
          lineId: line.lineId,
          productId: line.productId,
          name: line.name,
          variant: line.variant,
          unitPriceFen: line.unitPriceFen,
          lineTotalFen: line.lineTotalFen,
          quantity: line.quantity,
          imageUrl: line.imageUrl,
        })),
      };
      // One product per distinct productId, in order of first appearance in the order.
      const byId = new Map(productRows.map((product) => [product.productId, toProduct(product)]));
      const orderedProducts = [...new Set(order.lines.map((line) => line.productId))].flatMap((id) => {
        const product = byId.get(id);
        return product ? [product] : [];
      });
      return {
        order,
        products: orderedProducts,
        unreadableFields: JSON.parse(row.unreadableFieldsJson),
        inputs: {
          exchangeRate: row.exchangeRate,
          warehouseFeeVnd: row.warehouseFeeVnd,
          weightGrams: row.weightGrams,
          notes: row.notes,
        },
        translations: Object.fromEntries(lineRows.map((line) => [line.lineId, { nameVi: line.nameVi, variantVi: line.variantVi }])),
      };
    },

    // Returns false when the order does not exist.
    async updateOrderInputs(orderId: string, inputs: Partial<OrderInputs>): Promise<boolean> {
      const existing = await db.query.orders.findFirst({ where: eq(orders.orderId, orderId) });
      if (!existing) return false;
      if (Object.keys(inputs).length > 0) await db.update(orders).set(inputs).where(eq(orders.orderId, orderId));
      return true;
    },

    // Removes the order, its lines and its raw capture (it holds the buyer's contact details).
    // Products stay: other orders may use them. Returns false when the order does not exist.
    async deleteOrder(orderId: string): Promise<boolean> {
      const existing = await db.query.orders.findFirst({ where: eq(orders.orderId, orderId) });
      if (!existing) return false;
      await db.delete(orderLines).where(eq(orderLines.orderId, orderId));
      await db.delete(rawPayloads).where(and(eq(rawPayloads.type, "order"), eq(rawPayloads.externalId, orderId)));
      await db.delete(orders).where(eq(orders.orderId, orderId));
      return true;
    },

    async saveTranslations(items: LineTranslation[]): Promise<void> {
      for (const item of items) {
        await db.update(orderLines).set({ nameVi: item.nameVi, variantVi: item.variantVi }).where(eq(orderLines.lineId, item.lineId));
      }
    },

    async getSetting(key: string): Promise<string | undefined> {
      const row = await db.query.settings.findFirst({ where: eq(settings.key, key) });
      return row?.value;
    },

    async setSetting(key: string, value: string): Promise<void> {
      await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
    },
  };
}

export type Repository = ReturnType<typeof createRepository>;
