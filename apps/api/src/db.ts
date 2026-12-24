import { createDb } from "@nzd/db";
import { env } from "./env.ts";

export const db = createDb(env.DATABASE_URL);
