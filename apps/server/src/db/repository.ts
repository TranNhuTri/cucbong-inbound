import type { Order, OrderInputs, OrderMeta, Product } from "@cucbong/core";
import { and, asc, desc, eq, inArray, notInArray, sql } from "drizzle-orm";
import type { Database } from "./database";
import { orderLines, orders, products, rawPayloads, settings, users } from "./schema";

interface LineTranslation {
  lineId: string;
  nameVi: string;
  variantVi: string;
}

interface StoredOrder {
  order: Order;
  products: Product[];
  unreadableFields: string[];
  inputs: OrderInputs;
  translations: Record<string, { nameVi: string | null; variantVi: string | null }>;
  meta: OrderMeta;
}

export interface OrderSummary {
  orderId: string;
  paidAt: string;
  lineCount: number;
  totalPaidFen: number;
  meta: OrderMeta;
}

// Who acts and when; both optional so the same call works for tests and for imports without a signed-in user.
interface WriteOptions {
  actorId?: string;
  now?: Date;
}

export type UpdateInputsResult =
  | { status: "ok"; version: number }
  | { status: "not_found" }
  | { status: "version_conflict"; currentVersion: number };

interface RawPayloadInput {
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
  type Meta = Pick<typeof orders.$inferSelect, "version" | "importedBy" | "updatedBy" | "updatedAt">;

  // One lookup for all the people named in a set of orders.
  async function readMetas(rows: Meta[]): Promise<OrderMeta[]> {
    const ids = [...new Set(rows.flatMap((row) => [row.importedBy, row.updatedBy]).filter((id): id is string => id !== null))];
    const found = ids.length ? await db.select({ id: users.id, displayName: users.displayName }).from(users).where(inArray(users.id, ids)) : [];
    const names = new Map(found.map((user) => [user.id, user.displayName]));
    const ref = (id: string | null): OrderMeta["importedBy"] => (id && names.has(id) ? { userId: id, displayName: names.get(id)! } : null);
    return rows.map((row) => ({ version: row.version, importedBy: ref(row.importedBy), updatedBy: ref(row.updatedBy), updatedAt: row.updatedAt }));
  }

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
    // The first importer stays `importedBy`; every re-import bumps the version and records who did it.
    async saveOrder(order: Order, unreadableFields: string[], options: WriteOptions = {}): Promise<void> {
      const actorId = options.actorId ?? null;
      const updatedAt = (options.now ?? new Date()).toISOString();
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
      await db.transaction(async (tx) => {
        await tx
          .insert(orders)
          .values({ orderId: order.orderId, ...parsed, importedBy: actorId, updatedBy: actorId, updatedAt })
          .onConflictDoUpdate({ target: orders.orderId, set: { ...parsed, updatedBy: actorId, updatedAt, version: sql`${orders.version} + 1` } });

        const lineIds = order.lines.map((line) => line.lineId);
        await tx.delete(orderLines).where(sql`${orderLines.orderId} = ${order.orderId} and ${notInArray(orderLines.lineId, lineIds)}`);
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
          await tx.insert(orderLines).values({ lineId: line.lineId, ...parsedLine }).onConflictDoUpdate({ target: orderLines.lineId, set: parsedLine });
        }
      });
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

    // A snapshot page only knows its entry (line) id: this finds the order and product it belongs to.
    async findLineOwner(lineId: string): Promise<{ orderId: string; productId: string } | undefined> {
      const row = await db.query.orderLines.findFirst({ where: eq(orderLines.lineId, lineId), columns: { orderId: true, productId: true } });
      return row ?? undefined;
    },

    async listOrders(): Promise<OrderSummary[]> {
      const rows = await db
        .select({
          orderId: orders.orderId,
          paidAt: orders.paidAt,
          totalPaidFen: orders.totalPaidFen,
          version: orders.version,
          importedBy: orders.importedBy,
          updatedBy: orders.updatedBy,
          updatedAt: orders.updatedAt,
          // Written out in full: drizzle drops the table name from columns in a select, which made every order count all lines.
          lineCount: sql<number>`(select count(*) from order_lines where order_lines.order_id = orders.order_id)`,
        })
        .from(orders)
        .orderBy(desc(orders.paidAt));
      const metas = await readMetas(rows);
      return rows.map((row, index) => ({
        orderId: row.orderId,
        paidAt: row.paidAt,
        totalPaidFen: row.totalPaidFen,
        lineCount: Number(row.lineCount),
        meta: metas[index]!,
      }));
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
        meta: (await readMetas([row]))[0]!,
      };
    },

    // With `expectedVersion`, the edit only applies if nobody saved the order since the editor loaded it.
    async updateOrderInputs(
      orderId: string,
      inputs: Partial<OrderInputs>,
      options: WriteOptions & { expectedVersion?: number } = {},
    ): Promise<UpdateInputsResult> {
      const existing = await db.query.orders.findFirst({ where: eq(orders.orderId, orderId) });
      if (!existing) return { status: "not_found" };
      const { expectedVersion } = options;
      if (expectedVersion !== undefined && existing.version !== expectedVersion) {
        return { status: "version_conflict", currentVersion: existing.version };
      }
      if (Object.keys(inputs).length === 0) return { status: "ok", version: existing.version };

      const updatedAt = (options.now ?? new Date()).toISOString();
      // The version is checked again inside the UPDATE, so two saves at the same moment cannot both win.
      const [saved] = await db
        .update(orders)
        .set({ ...inputs, updatedBy: options.actorId ?? null, updatedAt, version: sql`${orders.version} + 1` })
        .where(and(eq(orders.orderId, orderId), eq(orders.version, existing.version)))
        .returning({ version: orders.version });
      if (saved) return { status: "ok", version: saved.version };
      const latest = await db.query.orders.findFirst({ where: eq(orders.orderId, orderId) });
      return latest ? { status: "version_conflict", currentVersion: latest.version } : { status: "not_found" };
    },

    // Removes the order, its lines and its raw capture.
    // Products stay: other orders may use them. Returns false when the order does not exist.
    async deleteOrder(orderId: string): Promise<boolean> {
      const existing = await db.query.orders.findFirst({ where: eq(orders.orderId, orderId) });
      if (!existing) return false;
      await db.transaction(async (tx) => {
        await tx.delete(orderLines).where(eq(orderLines.orderId, orderId));
        await tx.delete(rawPayloads).where(and(eq(rawPayloads.type, "order"), eq(rawPayloads.externalId, orderId)));
        await tx.delete(orders).where(eq(orders.orderId, orderId));
      });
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
