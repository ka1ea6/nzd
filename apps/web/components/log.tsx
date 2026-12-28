import type { Day } from "@nzd/db/rules";
import { CheckIcon, MinusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Cards, Pills } from "@/components/fields";
import { Circle } from "@/components/habit-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { newId } from "@/lib/changes";
import { areaHex } from "@/lib/colors";
import type { Area, Setback, Win } from "@/lib/types";
import { useTrack } from "@/lib/use-track";
import { cn } from "@/lib/utils";

// One-offs and step backs: the same thing in two directions.

/** Something that was written down. Only a step back has a note. */
export type Entry = Win & Partial<Pick<Setback, "note">>;

/** What changes an entry, by which way it went. */
function useLog() {
	const t = useTrack();
	const withNote = <E extends Partial<Pick<Setback, "note">>>(entry: E) => ({
		...entry,
		note: entry.note ?? null,
	});
	return (back: boolean) =>
		back
			? {
					add: (e: Omit<Entry, "loggedAt">) => t.addSetback.mutate(withNote(e)),
					update: (e: Pick<Entry, "id" | "areaId" | "text" | "note">) =>
						t.updateSetback.mutate(withNote(e)),
					tick: t.tickSetback.mutate,
					remove: t.removeSetback.mutate,
				}
			: {
					add: ({ id, areaId, day, text }: Omit<Entry, "loggedAt">) =>
						t.addWin.mutate({ id, areaId, day, text }),
					update: ({
						id,
						areaId,
						text,
					}: Pick<Entry, "id" | "areaId" | "text">) =>
						t.updateWin.mutate({ id, areaId, text }),
					tick: t.tickWin.mutate,
					remove: t.removeWin.mutate,
				};
}

/** The entries of a day, with the unticked ones still in their place. */
export const withUnticked = <T extends Entry>(
	ticked: T[],
	unticked: T[],
	isHere: (entry: T) => boolean,
) =>
	[
		...ticked.map((entry) => ({ ...entry, done: true })),
		...unticked.map((entry) => ({ ...entry, done: false })),
	]
		.filter(isHere)
		.sort((a, b) => a.loggedAt.getTime() - b.loggedAt.getTime());

/**
 * An entry in a folder. Tapping its words edits it, and its circle unticks it. It stays for a day
 * then, or until it's taken away.
 */
export function LogRow({
	entry,
	done,
	back = false,
	onEdit,
}: {
	entry: Entry;
	done: boolean;
	/** It's a step back. */
	back?: boolean;
	onEdit: () => void;
}) {
	const { add, tick, remove } = useLog()(back);
	const { id, text, note } = entry;
	return (
		<li className="flex min-h-14 items-center">
			<button
				type="button"
				aria-haspopup="dialog"
				aria-label={`Edit ${text}${back ? ", a step back" : ""}`}
				onClick={onEdit}
				className={cn(
					"wrap-anywhere min-h-14 min-w-0 flex-1 py-3 pr-4 text-left text-lg leading-tight",
					!done && "text-(--soft)",
				)}
			>
				{text}
				{note && (
					<span className="mt-1 block text-(--soft) text-base">{note}</span>
				)}
			</button>
			{!done && (
				<button
					type="button"
					aria-label={`Remove ${text}`}
					onClick={() => {
						remove({ id });
						toast(`Removed ${text}`, {
							action: {
								label: "Undo",
								onClick: () => {
									add(entry);
									tick({ id, done: false });
								},
							},
						});
					}}
					className="grid size-11 shrink-0 place-items-center rounded-full text-(--soft)"
				>
					<XIcon className="size-4.5" />
				</button>
			)}
			<button
				type="button"
				aria-label={`${text}${back ? ", a step back" : ""}`}
				aria-pressed={done}
				onClick={() => tick({ id, done: !done })}
				className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full"
			>
				<Circle filled={done}>
					{back ? <MinusIcon /> : done && <CheckIcon />}
				</Circle>
			</button>
		</li>
	);
}

const WAYS = ["step forward", "step back"] as const;

/** Writes down a step back that isn't a habit, or edits an entry of either kind. */
export function LogForm({
	entry,
	done = true,
	back: wasBack = true,
	areas,
	day,
	onDone,
}: {
	entry?: Entry;
	/** Whether the entry is ticked. */
	done?: boolean;
	back?: boolean;
	areas: Area[];
	day: Day;
	onDone: () => void;
}) {
	const log = useLog();
	const [back, setBack] = useState(wasBack);
	const [text, setText] = useState(entry?.text ?? "");
	const [note, setNote] = useState(entry?.note ?? "");
	const [areaId, setAreaId] = useState(entry?.areaId ?? "");
	return (
		<form
			className="grid gap-5"
			onSubmit={(event) => {
				event.preventDefault();
				const fields = { areaId: areaId || null, text, note };
				if (entry && back === wasBack)
					log(back).update({ id: entry.id, ...fields });
				else {
					const id = newId();
					log(back).add({ id, day, ...fields });
					if (!done) log(back).tick({ id, done });
					// The other way is another list. Out of the old one last, so it can't get lost.
					if (entry) log(wasBack).remove({ id: entry.id });
				}
				// Its folder may be closed, so say where it went.
				if (!entry || entry.areaId !== fields.areaId)
					toast(
						`${entry ? "Moved" : "Added"} to ${areas.find((a) => a.id === areaId)?.name ?? "Everything else"}`,
					);
				onDone();
			}}
		>
			<div className="grid gap-1.5">
				<label htmlFor="log-text">
					{back ? "What happened?" : "What did you do?"}
				</label>
				<Input
					id="log-text"
					value={text}
					onChange={(event) => setText(event.target.value)}
					required
					maxLength={200}
					autoComplete="off"
				/>
			</div>
			{entry && (
				<fieldset>
					<legend className="mb-1.5">It was a</legend>
					<Pills
						name="log-way"
						value={WAYS[back ? 1 : 0]}
						onChange={(way) => setBack(way === WAYS[1])}
						options={WAYS}
					/>
				</fieldset>
			)}
			{back && (
				<div className="grid gap-1.5">
					<label htmlFor="log-note">What set it off?</label>
					<Input
						id="log-note"
						value={note}
						onChange={(event) => setNote(event.target.value)}
						placeholder="Optional"
						maxLength={200}
						autoComplete="off"
					/>
				</div>
			)}
			{areas.length > 0 && (
				<Cards
					legend="Area"
					name="log-area"
					value={areaId}
					onChange={setAreaId}
					options={[
						...areas.map((a) => ({
							value: a.id,
							label: a.name,
							color: areaHex(a),
						})),
						{ value: "", label: "No area", color: areaHex() },
					]}
				/>
			)}
			<Button type="submit">{entry ? "Save" : "Log it"}</Button>
			{back && (
				<p className="text-muted-foreground text-sm">
					It takes 1 off the day. Only you can see it.
				</p>
			)}
		</form>
	);
}
