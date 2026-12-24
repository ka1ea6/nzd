import { type Day, MAX_COUNT } from "@nzd/db/rules";
import { EllipsisIcon, MinusIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
	describeDue,
	describePause,
	describeProgress,
	isCounted,
} from "@/lib/describe";
import { signed } from "@/lib/format";
import type { Habit } from "@/lib/types";
import { useTrack } from "@/lib/use-track";
import { cn } from "@/lib/utils";

const side = "grid size-9 shrink-0 place-items-center";

/** What it does to the day's counter. */
export const Steps = ({ n }: { n: number }) => (
	<>
		<span className="mr-0.5 font-semibold text-foreground">
			{signed(n)}
		</span>{" "}
	</>
);

/** A habit in its area's block. Tapping it ticks it, or adds one; the dots open its own page. */
export function HabitChip({
	habit,
	day,
	isToday,
}: {
	habit: Habit;
	day: Day;
	isToday: boolean;
}) {
	const { mark } = useTrack();
	const { id, name, target } = habit;
	const count = habit.entries[day] ?? 0;
	const set = (next: number) => mark.mutate({ id, day, count: next });

	const isStop = habit.kind === "stop";
	const counted = isCounted(habit);
	const done = !isStop && count >= (counted ? target : 1);
	const paused = describePause(habit, day);
	const progress = describeProgress(habit, day, isToday);
	const left = isToday && !habit.archived ? describeDue(habit, day) : null;

	const text = (
		<>
			<span className="wrap-anywhere block font-semibold">{name}</span>
			<span
				id={`about-${id}`}
				className="mt-1 block text-muted-foreground text-sm"
			>
				<Steps n={isStop ? -habit.weight : habit.weight} />
				{[paused, progress].filter(Boolean).join(", ")}
				{left && (
					<span
						className={cn("block", left.urgent && "font-bold text-foreground")}
					>
						{left.text}
					</span>
				)}
			</span>
		</>
	);
	const tap = "flex min-w-0 flex-1 flex-col py-2.5 pl-3 text-left";
	const details = (
		<Link
			href={`/app/habit/${id}`}
			aria-label={`Details for ${name}`}
			className={side}
		>
			<EllipsisIcon className="size-5" />
		</Link>
	);
	const undo = count > 0 && (
		<button
			type="button"
			aria-label={`Undo one for ${name}`}
			onClick={() => set(count - 1)}
			className={side}
		>
			<MinusIcon className="size-5" />
		</button>
	);

	if (isStop)
		return (
			<li className="chip" data-wide="">
				<div className={cn(tap, "pr-3")}>{text}</div>
				<div className="flex items-center gap-1">
					{undo}
					<Button
						variant="outline"
						size="sm"
						disabled={count >= MAX_COUNT}
						aria-label={`${target === 0 ? "I slipped" : "Log one"}: ${name}`}
						onClick={() => set(count + 1)}
					>
						{target === 0 ? "I slipped" : "Log one"}
					</Button>
					{details}
				</div>
				{count > 0 && <SlipNote key={day} habit={habit} day={day} />}
			</li>
		);
	return (
		<li
			className="chip"
			data-done={done ? "" : undefined}
			data-due={left?.urgent && !done ? "" : undefined}
		>
			<button
				type="button"
				data-tap=""
				aria-label={counted ? `Add one: ${name}` : name}
				aria-describedby={`about-${id}`}
				aria-pressed={counted ? undefined : count > 0}
				disabled={counted && count >= MAX_COUNT}
				onClick={() => set(counted ? count + 1 : count > 0 ? 0 : 1)}
				className={tap}
			>
				{text}
			</button>
			<div className="flex flex-col justify-between">
				{details}
				{counted && undo}
			</div>
			{counted && !done && (
				<span className="bar" style={{ width: `${(count / target) * 100}%` }} />
			)}
		</li>
	);
}

/** An optional line on what set off a slip. */
function SlipNote({ habit, day }: { habit: Habit; day: Day }) {
	const { noteSlip } = useTrack();
	const saved = habit.notes[day] ?? "";
	const [note, setNote] = useState(saved);
	const changed = note.trim() !== saved;
	return (
		<form
			className="flex basis-full items-center gap-2 px-3 pb-3"
			onSubmit={(event) => {
				event.preventDefault();
				if (changed) noteSlip.mutate({ id: habit.id, day, note });
			}}
		>
			<input
				value={note}
				onChange={(event) => setNote(event.target.value)}
				aria-label={`What set it off? ${habit.name}`}
				placeholder="What set it off? (optional)"
				maxLength={200}
				autoComplete="off"
				className="h-9 min-w-0 flex-1 border-input border-b bg-transparent text-base outline-none placeholder:text-muted-foreground focus:border-foreground"
			/>
			{changed && (
				<Button type="submit" size="sm" disabled={noteSlip.isPending}>
					Save
				</Button>
			)}
		</form>
	);
}
