import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { type Db, schema as s } from "@nzd/db";
import { MAX_PICTURE } from "@nzd/db/rules";
import { TRPCError } from "@trpc/server";
import { AwsClient } from "aws4fetch";
import { and, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { Router, raw } from "express";
import { z } from "zod";
import { db } from "./db.ts";
import { env } from "./env.ts";
import { createContext } from "./trpc/init.ts";
import { assertPicture } from "./trpc/routers/challenges.ts";

// With R2 set up, pictures go to a private bucket and the API sends them back, so it can check who's
// asking. Without it they go to a folder. Ones already in the folder keep being served from it.
const r2 = env.R2_BUCKET
	? new AwsClient({
			accessKeyId: env.R2_ACCESS_KEY_ID ?? "",
			secretAccessKey: env.R2_SECRET_ACCESS_KEY ?? "",
			service: "s3",
			region: "auto",
		})
	: null;
const inBucket = (id: string) =>
	`https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${env.R2_BUCKET}/${id}.jpg`;
const FOLDER = fileURLToPath(new URL("../uploads/", import.meta.url));
const onDisk = (id: string) => `${FOLDER}${id}.jpg`;

export async function savePicture(id: string, jpeg: Buffer) {
	if (!r2) {
		await mkdir(FOLDER, { recursive: true });
		await writeFile(onDisk(id), jpeg);
		return;
	}
	const put = await r2.fetch(inBucket(id), {
		method: "PUT",
		body: new Uint8Array(jpeg),
		headers: { "content-type": "image/jpeg" },
	});
	if (!put.ok) throw new Error(`R2 PUT: ${put.status} ${await put.text()}`);
}

export async function loadPicture(id: string) {
	const file = await readFile(onDisk(id)).catch(() => null);
	if (file || !r2) return file;
	const got = await r2.fetch(inBucket(id));
	if (got.status === 404) return null;
	if (!got.ok) throw new Error(`R2 GET: ${got.status}`);
	return Buffer.from(await got.arrayBuffer());
}

async function deletePicture(id: string) {
	await rm(onDisk(id), { force: true });
	const gone = await r2?.fetch(inBucket(id), { method: "DELETE" });
	if (gone && !gone.ok) throw new Error(`R2 DELETE: ${gone.status}`);
}

/** Deletes the files that were never shared, or whose note is gone, a day after they were added. */
export async function sweepPictures(db: Db) {
	const p = s.picture;
	const gone = await db
		.delete(p)
		.where(
			and(isNull(p.postId), lt(p.createdAt, sql`now() - interval '1 day'`)),
		)
		.returning({ id: p.id });
	for (const { id } of gone)
		await deletePicture(id).catch((error) =>
			console.error(`Picture ${id} wasn't deleted:`, error),
		);
	return gone.length;
}

/** Under /api because the proxy already sends that here. */
export const pictures = Router();

/** Takes one JPEG and answers with its id, for `challenges.post`. */
pictures.post(
	"/",
	raw({ type: "image/jpeg", limit: MAX_PICTURE }),
	async (req, res) => {
		const { session } = await createContext({ req });
		if (!session) {
			res.status(401).json({ error: "Sign in first." });
			return;
		}
		const jpeg: unknown = req.body;
		// It's served as a JPEG, so nothing else gets in.
		if (
			!Buffer.isBuffer(jpeg) ||
			jpeg.subarray(0, 3).toString("hex") !== "ffd8ff"
		) {
			res.status(415).json({ error: "That picture can’t be used." });
			return;
		}
		const userId = session.user.id;
		const p = s.picture;
		const recent = await db.$count(
			p,
			and(
				eq(p.userId, userId),
				gte(p.createdAt, sql`now() - interval '1 day'`),
			),
		);
		if (recent >= 40) {
			res
				.status(429)
				.json({ error: "That’s 40 pictures in a day. Add more tomorrow." });
			return;
		}
		// The row first: without one, nothing would ever delete the file.
		const id = randomUUID();
		await db.insert(p).values({ id, userId });
		await savePicture(id, jpeg);
		res.status(201).json({ id });
	},
);

pictures.get("/:id", async (req, res) => {
	const { data: id } = z.uuid().safeParse(req.params.id);
	const { session } = await createContext({ req });
	const jpeg =
		id &&
		(await assertPicture(db, id, session?.user.id)
			.then(() => loadPicture(id))
			.catch((error: unknown) => {
				if (error instanceof TRPCError && error.code === "NOT_FOUND")
					return null;
				throw error;
			}));
	if (!jpeg) {
		res.status(404).json({ error: "Not found" });
		return;
	}
	// Private: who may see it depends on who's asking.
	res.set("Cache-Control", "private, max-age=86400").type("jpeg").send(jpeg);
});
