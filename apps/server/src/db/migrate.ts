import { migrateDatabase } from "./database";

const url = process.env.MIGRATION_DATABASE_URL;
if (!url) throw new Error("MIGRATION_DATABASE_URL is not set");
await migrateDatabase(url);
console.log("Migrations applied");
