"use client";

import { type Day, MAX_PICTURE, MAX_PICTURES } from "@nzd/db/rules";
import { useMutation } from "@tanstack/react-query";
import { PlusIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { AskButton, Sheet } from "@/components/reveal";
import { Button } from "@/components/ui/button";
import { useDates } from "@/lib/dates";
import { API_URL } from "@/lib/env";
import { useTRPC } from "@/lib/trpc/client";
import type { Challenge } from "@/lib/types";
import { showError } from "@/lib/use-track";
import { cn } from "@/lib/utils";

/** The longest side of a picture, in pixels. */
const SIDE = 2000;

/** A smaller JPEG that fits. Redrawing it also drops hidden details, such as where it was taken. */
async function shrink(file: File) {
	const image = await createImageBitmap(file);
	const scale = Math.min(1, SIDE / Math.max(image.width, image.height));
	const canvas = document.createElement("canvas");
	canvas.width = Math.max(1, Math.round(image.width * scale));
	canvas.height = Math.max(1, Math.round(image.height * scale));
	const context = canvas.getContext("2d");
	if (!context) throw new Error("No canvas");
	// See-through parts would turn black.
	context.fillStyle = "#fff";
	context.fillRect(0, 0, canvas.width, canvas.height);
	context.drawImage(image, 0, 0, canvas.width, canvas.height);
	image.close();
	for (const quality of [0.85, 0.6, 0.3]) {
		const jpeg = await new Promise<Blob | null>((resolve) =>
			canvas.toBlob(resolve, "image/jpeg", quality),
		);
		if (jpeg && jpeg.size <= MAX_PICTURE) return jpeg;
	}
	throw new Error("Too big");
}

/** Sends a picture and resolves to its id. */
function upload(jpeg: Blob, onProgress: (share: number) => void) {
	// XHR rather than fetch: it says how far along it is.
	return new Promise<string>((resolve, reject) => {
		const xhr = new XMLHttpRequest();
		xhr.open("POST", `${API_URL}/api/pictures`);
		xhr.withCredentials = true;
		xhr.responseType = "json";
		xhr.setRequestHeader("content-type", "image/jpeg");
		xhr.upload.onprogress = (e) =>
			e.lengthComputable && onProgress(e.loaded / e.total);
		xhr.onload = () =>
			xhr.response?.id
				? resolve(xhr.response.id)
				: reject(new Error(xhr.response?.error ?? "That didn’t upload."));
		xhr.onerror = () =>
			reject(new Error("Can’t reach the server, so that didn’t upload."));
		xhr.send(jpeg);
	});
}

/** One that was picked. It has an id once it's uploaded. */
type Picked = { key: string; preview: string; share: number; id?: string };

function PostForm({
	id,
	open,
	today,
	onDone,
}: {
	id: string;
	/** Whether the challenge is open to everyone. */
	open: boolean;
	today: Day;
	onDone: () => void;
}) {
	const trpc = useTRPC();
	const router = useRouter();
	const [note, setNote] = useState("");
	const [picked, setPicked] = useState<Picked[]>([]);
	const post = useMutation(
		trpc.challenges.post.mutationOptions({
			onSuccess: () => {
				toast("Shared");
				router.refresh();
				onDone();
			},
			onError: showError,
		}),
	);
	const uploading = picked.some((p) => !p.id);
	const drop = (key: string) =>
		setPicked((all) => all.filter((p) => p.key !== key));

	async function add(files: File[]) {
		const room = MAX_PICTURES - picked.length;
		if (files.length > room) toast(`Up to ${MAX_PICTURES} pictures at a time`);
		const added = files.slice(0, room).map((file) => {
			const preview = URL.createObjectURL(file);
			return { file, key: preview, preview, share: 0 };
		});
		setPicked((all) => [
			...all,
			...added.map(({ key, preview, share }) => ({ key, preview, share })),
		]);
		const update = (key: string, change: Partial<Picked>) =>
			setPicked((all) =>
				all.map((p) => (p.key === key ? { ...p, ...change } : p)),
			);
		// One after the other, so they stay in order.
		for (const { file, key } of added) {
			const jpeg = await shrink(file).catch(() => null);
			if (!jpeg) {
				toast.error("That picture can’t be used. Try another one.");
				drop(key);
				continue;
			}
			await upload(jpeg, (share) => update(key, { share })).then(
				(id) => update(key, { id }),
				(error: Error) => {
					toast.error(error.message);
					drop(key);
				},
			);
		}
	}

	return (
		<form
			className="grid gap-5"
			onSubmit={(event) => {
				event.preventDefault();
				post.mutate({
					id,
					today,
					note,
					pictures: picked.flatMap((p) => p.id ?? []),
				});
			}}
		>
			<div className="grid gap-1.5">
				<label htmlFor="post-note">How did it go?</label>
				<textarea
					id="post-note"
					value={note}
					onChange={(event) => setNote(event.target.value)}
					rows={3}
					maxLength={500}
					className="w-full resize-none rounded-lg bg-(--control) px-3 py-2.5"
				/>
			</div>
			<ul className="grid grid-cols-4 gap-2.5" aria-label="Pictures">
				{picked.map(({ key, preview, share, id }, i) => (
					<li
						key={key}
						className="relative aspect-square overflow-hidden rounded-lg bg-muted"
					>
						<img
							src={preview}
							alt={`${i + 1}`}
							className={cn(
								"size-full object-cover transition-opacity",
								!id && "opacity-50",
							)}
						/>
						{id ? (
							<button
								type="button"
								aria-label={`Remove picture ${i + 1}`}
								onClick={() => drop(key)}
								className="absolute top-1 right-1 grid size-7 place-items-center rounded-full bg-foreground text-white"
							>
								<XIcon className="size-4" />
							</button>
						) : (
							<progress
								aria-label={`Uploading picture ${i + 1}`}
								value={share}
								className="absolute inset-x-1.5 bottom-1.5 h-1.5 w-[calc(100%-0.75rem)] appearance-none overflow-hidden rounded-full [&::-moz-progress-bar]:bg-foreground [&::-webkit-progress-bar]:bg-white [&::-webkit-progress-value]:bg-foreground"
							/>
						)}
					</li>
				))}
				{picked.length < MAX_PICTURES && (
					<li className={picked.length ? "" : "col-span-full"}>
						<label
							className={cn(
								"flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-(--control) font-semibold has-focus-visible:outline-2",
								picked.length ? "aspect-square" : "h-14",
							)}
						>
							<PlusIcon className="size-5" />
							<span className={picked.length ? "sr-only" : ""}>
								Add pictures
							</span>
							<input
								type="file"
								accept="image/*"
								multiple
								className="sr-only"
								onChange={({ target }) => {
									add([...(target.files ?? [])]);
									// So the same one can be picked again.
									target.value = "";
								}}
							/>
						</label>
					</li>
				)}
			</ul>
			<div className="grid gap-2">
				<Button
					type="submit"
					disabled={
						post.isPending || uploading || (!note.trim() && !picked.length)
					}
				>
					{uploading ? "Uploading" : "Share it"}
				</Button>
				<p className="text-center text-muted-foreground text-sm">
					{open
						? "Anyone can see it, even without an account."
						: "Only invited people can see it."}
				</p>
			</div>
		</form>
	);
}

export function NewPost({
	id,
	open: isPublic,
	today,
}: {
	id: string;
	open: boolean;
	today: Day;
}) {
	const [open, setOpen] = useState(false);
	return (
		<>
			<Button variant="outline" size="sm" onClick={() => setOpen(true)}>
				Add a note or picture
			</Button>
			<Sheet open={open} onOpenChange={setOpen} title="Add a note or picture">
				<PostForm
					id={id}
					open={isPublic}
					today={today}
					onDone={() => setOpen(false)}
				/>
			</Sheet>
		</>
	);
}

/** What people shared, the newest first. */
export function Posts({
	posts,
	isMine,
	children,
}: {
	posts: Challenge["posts"];
	/** Whoever made the challenge can take anything down. */
	isMine: boolean;
	/** A way to add one. */
	children?: React.ReactNode;
}) {
	const dates = useDates();
	const trpc = useTRPC();
	const router = useRouter();
	const remove = useMutation(
		trpc.challenges.removePost.mutationOptions({
			onSuccess: () => router.refresh(),
			onError: showError,
		}),
	);
	return (
		<section className="mt-10">
			<div className="mb-4 flex items-center justify-between gap-4">
				<h2>Notes and pictures</h2>
				{children}
			</div>
			{!posts.length && (
				<p className="text-muted-foreground">Nothing shared yet.</p>
			)}
			<ul className="gap-3 sm:columns-2 md:gap-4">
				{posts.map(({ id, username, isMe, day, note, pictures }) => {
					const who = isMe ? "You" : username;
					return (
						<li
							key={id}
							className="mb-3 break-inside-avoid overflow-hidden rounded-2xl bg-muted md:mb-4"
						>
							{pictures.length > 0 && (
								<div
									className={cn("grid gap-0.5", pictures[1] && "grid-cols-2")}
								>
									{pictures.map((picture, i) => (
										<a
											key={picture}
											href={`${API_URL}/api/pictures/${picture}`}
											target="_blank"
											rel="noreferrer"
											// An odd one out takes the whole row.
											className={
												i === 0 && pictures.length === 3 ? "col-span-2" : ""
											}
										>
											<img
												src={`${API_URL}/api/pictures/${picture}`}
												alt={`${who}, ${dates.shortDay(day)}`}
												loading="lazy"
												className="aspect-4/3 w-full object-cover"
											/>
										</a>
									))}
								</div>
							)}
							<div className="p-4">
								<p className="flex items-baseline justify-between gap-3">
									<b className="wrap-anywhere">{who}</b>
									<span className="shrink-0 text-muted-foreground text-sm">
										{dates.shortDay(day)}
									</span>
								</p>
								{note && (
									<p className="wrap-anywhere mt-1 whitespace-pre-line">
										{note}
									</p>
								)}
								{(isMe || isMine) && (
									<AskButton
										label="Remove"
										title="Remove this?"
										action="Remove"
										className="mt-2 text-sm"
										disabled={remove.isPending}
										onConfirm={() => remove.mutate({ id })}
									>
										{pictures.length
											? "It goes for everyone, pictures included."
											: "It goes for everyone."}
									</AskButton>
								)}
							</div>
						</li>
					);
				})}
			</ul>
		</section>
	);
}
