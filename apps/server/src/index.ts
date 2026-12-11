import { loadConfig } from "./config";

// Placeholder until the Hono app arrives in M1/T6.
const config = loadConfig();
console.log(`server config: port ${config.port}, db ${config.dbPath}`);
