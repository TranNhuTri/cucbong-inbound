import type { SeoContent } from "@cucbong/core";
import { eq, inArray } from "drizzle-orm";
import type { Database } from "./database";
import { productSeo } from "./schema";

type SeoRow = typeof productSeo.$inferSelect;

function toContent(row: SeoRow): SeoContent {
  return { productId: row.productId, name: row.name, description: row.description, updatedAt: row.updatedAt };
}

// The SEO name and description of products. Length limits and warnings are the service's job (T3, T4);
// this layer only guarantees that existing content is never replaced by accident.
export function createSeoRepository(db: Database) {
  return {
    async getContent(productId: string): Promise<SeoContent | undefined> {
      const row = await db.query.productSeo.findFirst({ where: eq(productSeo.productId, productId) });
      return row ? toContent(row) : undefined;
    },

    async getCreatedAt(productId: string): Promise<string | undefined> {
      const row = await db.query.productSeo.findFirst({ where: eq(productSeo.productId, productId), columns: { createdAt: true } });
      return row?.createdAt;
    },

    // Products without content are simply absent from the result.
    async getContents(productIds: string[]): Promise<Record<string, SeoContent>> {
      if (productIds.length === 0) return {};
      const rows = await db.select().from(productSeo).where(inArray(productSeo.productId, productIds));
      return Object.fromEntries(rows.map((row) => [row.productId, toContent(row)]));
    },

    // Without `overwrite` the insert does nothing when a row exists, in one statement, so two writers cannot both win.
    async saveContent(input: { productId: string; name: string; description: string; overwrite: boolean; now: Date }): Promise<"saved" | "already_has_content"> {
      const now = input.now.toISOString();
      const values = { productId: input.productId, name: input.name, description: input.description, createdAt: now, updatedAt: now };
      const insert = db.insert(productSeo).values(values);
      if (!input.overwrite) {
        const rows = await insert.onConflictDoNothing().returning({ productId: productSeo.productId });
        return rows.length > 0 ? "saved" : "already_has_content";
      }
      await insert.onConflictDoUpdate({ target: productSeo.productId, set: { name: input.name, description: input.description, updatedAt: now } });
      return "saved";
    },

    // A person edits from the web: last write wins, only the given fields change.
    // A product without content needs both fields; otherwise there is nothing to edit and the result is undefined.
    async updateContent(productId: string, change: { name?: string; description?: string }, now: Date): Promise<SeoContent | undefined> {
      const at = now.toISOString();
      if (change.name !== undefined && change.description !== undefined) {
        const [row] = await db
          .insert(productSeo)
          .values({ productId, name: change.name, description: change.description, createdAt: at, updatedAt: at })
          .onConflictDoUpdate({ target: productSeo.productId, set: { name: change.name, description: change.description, updatedAt: at } })
          .returning();
        return row ? toContent(row) : undefined;
      }
      const set = { ...(change.name !== undefined && { name: change.name }), ...(change.description !== undefined && { description: change.description }), updatedAt: at };
      const [row] = await db.update(productSeo).set(set).where(eq(productSeo.productId, productId)).returning();
      return row ? toContent(row) : undefined;
    },
  };
}

export type SeoRepository = ReturnType<typeof createSeoRepository>;
