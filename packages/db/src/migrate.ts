// Applies drizzle/*.sql in production (drizzle-kit is a dev tool). The deploy runs this before starting the API:
//   node packages/db/src/migrate.ts
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDb } from "./index.ts";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const db = createDb(url);
await migrate(db, {
	migrationsFolder: new URL("../drizzle", import.meta.url).pathname,
});
await db.$client.end();
console.log("Migrations applied");
