import { type Day, habitStreak, isSafe, MAX_COUNT } from "@nzd/db/rules";
import { CheckIcon, MinusIcon, PencilIcon, PlusIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Flame } from "@/components/streak";
import { Button } from "@/components/ui/button";
import { describeStreak, isCounted } from "@/lib/describe";
import type { Habit } from "@/lib/types";
import { useTrack } from "@/lib/use-track";
import { cn } from "@/lib/utils";

/** A line in a folder: what it is on the left, one control on the right. */
export const rowClass =
	"flex min-h-14 w-full items-center justify-between gap-4 text-left text-lg leading-tight";

/** The circle at the end of a line. */
export const Circle = ({
	filled,
	children,
}: {
	filled?: boolean;
	children?: React.ReactNode;
}) => (
	<span
		className={cn(
			"grid size-7 shrink-0 place-items-center rounded-full border-2 border-foreground [&_svg]:size-4 [&_svg]:stroke-3",
			filled && "bg-foreground text-white",
		)}
	>
		{children}
	</span>
);

/** Logs a habit so many times on a day. At none its note goes too, so there's a way back. */
function useMark(habit: Habit, day: Day) {
	const { mark, noteHabit } = useTrack();
	const { id, name } = habit;
	return (next: number, onSuccess?: () => void) => {
		const count = habit.entries[day] ?? 0;
		const note = habit.notes[day];
		mark.mutate({ id, day, count: next }, { onSuccess });
		if (!next && note)
			toast(`Removed the note on ${name} too`, {
				action: {
					label: "Undo",
					onClick: () => {
						mark.mutate({ id, day, count });
						noteHabit.mutate({ id, day, note });
					},
				},
			});
	};
}

/** Ticks a habit, counts it up, or for one you're cutting down on, logs it. */
export function HabitControl({
	habit,
	day,
	name = habit.name,
	onSaved,
}: {
	habit: Habit;
	day: Day;
	name?: string;
	onSaved?: () => void;
}) {
	const mark = useMark(habit, day);
	const { target } = habit;
	const count = habit.entries[day] ?? 0;
	const set = (next: number) => mark(next, onSaved);

	const isStop = habit.kind === "stop";
	const counted = isCounted(habit);
	const done = !isStop && count >= (counted ? target : 1);

	if (!isStop && !counted)
		return (
			<button
				type="button"
				aria-label={name}
				aria-pressed={done}
				onClick={() => set(done ? 0 : 1)}
				className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full"
			>
				<Circle filled={done}>{done && <CheckIcon />}</Circle>
			</button>
		);

	// Once is enough for something you don't want to do at all. With a limit, how many matters.
	const isSlip = isStop && target === 0;
	const add = isSlip ? "I slipped" : isStop ? "Log one" : "Add one";
	if (isSlip || (isStop && !count))
		return (
			<Button
				variant={count ? "default" : "outline"}
				size="sm"
				aria-label={`${add}: ${name}`}
				aria-pressed={isSlip ? count > 0 : undefined}
				onClick={() => set(count ? 0 : 1)}
			>
				{count ? "Slipped" : add}
			</Button>
		);
	return (
		// Pulled out so the circle lines up with the others.
		<span className="-mr-2 flex shrink-0 items-center">
			{count > 0 && (
				<button
					type="button"
					aria-label={`Undo one for ${name}`}
					onClick={() => set(count - 1)}
					className="grid size-11 place-items-center rounded-full"
				>
					<MinusIcon className="size-5" />
				</button>
			)}
			<span className="min-w-6 text-center text-base">
				{isStop ? count : `${count}/${target}`}
			</span>
			<button
				type="button"
				aria-label={`${add}: ${name}`}
				disabled={count >= MAX_COUNT}
				onClick={() => set(count + 1)}
				className="grid size-11 place-items-center rounded-full"
			>
				<Circle filled={done}>{done ? <CheckIcon /> : <PlusIcon />}</Circle>
			</button>
		</span>
	);
}

/** A habit's streak as it stood on a day. */
export const HabitFlame = ({ habit, day }: { habit: Habit; day: Day }) => (
	<Flame
		run={habitStreak(habit, day)}
		period={habit.period}
		safe={isSafe(habit, day)}
		label={describeStreak(habit, day)}
	/>
);

/** A habit in its area's folder. Once there's something logged, a note can go with it. */
export function HabitRow({ habit, day }: { habit: Habit; day: Day }) {
	const mark = useMark(habit, day);
	const [isNoting, setNoting] = useState(false);
	const { name } = habit;
	const count = habit.entries[day] ?? 0;
	const isStop = habit.kind === "stop";
	const hasField =
		count > 0 && (isStop || isNoting || Boolean(habit.notes[day]));
	// A plain tick can be tapped anywhere on the line.
	const isPlain = !isStop && !isCounted(habit);
	return (
		<li className={cn(rowClass, "relative")}>
			<div className={cn("min-w-0 flex-1", hasField && "pt-3 pb-1.5")}>
				{isPlain ? (
					<button
						type="button"
						aria-pressed={count > 0}
						onClick={() => mark(count ? 0 : 1)}
						className="wrap-anywhere text-left after:absolute after:inset-0"
					>
						{name}
					</button>
				) : (
					<span className="wrap-anywhere">{name}</span>
				)}
				{count > 0 && !hasField && (
					<button
						type="button"
						aria-label={`Add a note to ${name}`}
						onClick={() => setNoting(true)}
						// Small, but it can be tapped as easily as the rest.
						className="relative z-1 ml-2 inline-grid size-5 place-items-center align-[-0.2em] text-(--soft) before:absolute before:-inset-3"
					>
						<PencilIcon className="size-3.5" />
					</button>
				)}
				{hasField && (
					<NoteField
						key={day}
						habit={habit}
						day={day}
						autoFocus={isNoting}
						onFocus={() => setNoting(true)}
						onLeave={() => setNoting(false)}
					/>
				)}
			</div>
			<HabitFlame habit={habit} day={day} />
			{isPlain ? (
				<Circle filled={count > 0}>{count > 0 && <CheckIcon />}</Circle>
			) : (
				<HabitControl habit={habit} day={day} />
			)}
		</li>
	);
}

/**
 * What set off a slip, or anything about a day it was done, if they want to say. Saves itself
 * shortly after they stop typing.
 */
function NoteField({
	habit,
	day,
	autoFocus,
	onFocus,
	onLeave,
}: {
	habit: Habit;
	day: Day;
	autoFocus: boolean;
	onFocus: () => void;
	/** It was left empty. */
	onLeave: () => void;
}) {
	const { mutate } = useTrack().noteHabit;
	const { id, name } = habit;
	const saved = habit.notes[day] ?? "";
	const [note, setNote] = useState(saved);
	const changed = note.trim() !== saved;
	const label = habit.kind === "stop" ? "What set it off?" : "Add a note";
	useEffect(() => {
		if (!changed) return;
		const timer = setTimeout(() => mutate({ id, day, note }), 700);
		return () => clearTimeout(timer);
	}, [changed, note, id, day, mutate]);
	return (
		<input
			value={note}
			onChange={(event) => setNote(event.target.value)}
			// biome-ignore lint/a11y/noAutofocus: only once they asked for it.
			autoFocus={autoFocus}
			onFocus={onFocus}
			onBlur={() => {
				// Leaving, for another page or a closed folder, can't wait for the timer.
				if (changed) mutate({ id, day, note });
				if (!note.trim()) onLeave();
			}}
			onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
			aria-label={`${label} ${name}`}
			placeholder={label}
			maxLength={200}
			autoComplete="off"
			className="relative z-1 block h-8 w-full bg-transparent text-base text-(--soft) outline-none placeholder:text-(--soft)"
		/>
	);
}
