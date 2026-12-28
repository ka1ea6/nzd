import type { Day } from "@nzd/db/rules";
import { CheckIcon, MinusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Cards, HowLong, Pills, textareaClass } from "@/components/fields";
import { Circle, Details } from "@/components/habit-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { newId } from "@/lib/changes";
import { areaHex } from "@/lib/colors";
import type { Area, Setback, Win } from "@/lib/types";
import { useTrack } from "@/lib/use-track";
import { cn } from "@/lib/utils";

// One-offs and step backs: the same thing in two directions.

/** Something that was written down. */
export type Entry = Win | Setback;

/** What changes an entry, by which way it went. */
function useLog() {
	const t = useTrack();
	return (back: boolean) =>
		back
			? {
					add: t.addSetback.mutate,
					update: t.updateSetback.mutate,
					tick: t.tickSetback.mutate,
					remove: t.removeSetback.mutate,
				}
			: {
					add: t.addWin.mutate,
					update: t.updateWin.mutate,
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
	const { id, text, note, minutes } = entry;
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
				{(note || minutes) && (
					<span className="mt-1 block whitespace-pre-line text-(--soft) text-base">
						<Details minutes={minutes} note={note} />
					</span>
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
	const [minutes, setMinutes] = useState(entry?.minutes ?? 0);
	const [areaId, setAreaId] = useState(entry?.areaId ?? "");
	const area = areas.find((a) => a.id === areaId);
	return (
		<form
			className="grid gap-5"
			onSubmit={(event) => {
				event.preventDefault();
				const fields = { areaId: areaId || null, text, note, minutes };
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
						`${entry ? "Moved" : "Added"} to ${area?.name ?? "Everything else"}`,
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
			<HowLong value={minutes} onChange={setMinutes} hex={areaHex(area)} />
			<div className="grid gap-1.5">
				<label htmlFor="log-note">{back ? "What set it off?" : "Note"}</label>
				<textarea
					id="log-note"
					value={note}
					onChange={(event) => setNote(event.target.value)}
					placeholder="Optional"
					rows={3}
					maxLength={500}
					className={textareaClass}
				/>
			</div>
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
