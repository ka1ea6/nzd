import { defineConfig } from "drizzle-kit";

// The API's .env is the one place DATABASE_URL lives in development.
try {
	process.loadEnvFile("../../apps/api/.env");
} catch {}

export default defineConfig({
	dialect: "postgresql",
	schema: "./src/schema.ts",
	out: "./drizzle",
	dbCredentials: { url: process.env.DATABASE_URL ?? "" },
	casing: "snake_case",
	strict: true,
});
