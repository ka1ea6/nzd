import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema.ts";

export function createDb(url: string) {
	return drizzle(url, { schema, casing: "snake_case" });
}

export type Db = ReturnType<typeof createDb>;
export { schema };
