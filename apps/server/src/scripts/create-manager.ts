import { parseArgs } from "node:util";
import { loadConfig } from "../config";
import { createAccountRepository } from "../db/account-repository";
import { openDatabase } from "../db/database";
import { ensureManager } from "../services/user-service";

// pnpm --filter @cucbong/server create-manager --email boss@example.com --name "Tên hiển thị"
// Prints a link (valid 48 hours, works once) where the manager picks a password.
const { values } = parseArgs({ options: { email: { type: "string" }, name: { type: "string" } } });
if (!values.email || !values.name) {
  console.error('Usage: create-manager --email <email> --name "<display name>"');
  process.exit(1);
}

const config = loadConfig();
const accounts = createAccountRepository(await openDatabase(config.databaseUrl));
const { user, inviteUrl, expiresAt } = await ensureManager(accounts, { email: values.email, displayName: values.name }, config.appOrigin, new Date());
console.log(`Manager: ${user.displayName} <${user.email}>`);
console.log(`Open this link to set the password (until ${expiresAt}):`);
console.log(inviteUrl);
process.exit(0);
