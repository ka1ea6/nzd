import { type Day, habitStreak, isSafe, MAX_COUNT } from "@nzd/db/rules";
import { CheckIcon, MinusIcon, PencilIcon, PlusIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { HowLong, textareaClass } from "@/components/fields";
import { Flame } from "@/components/streak";
import { Button } from "@/components/ui/button";
import { areaHex } from "@/lib/colors";
import { describeStreak, isCounted } from "@/lib/describe";
import { duration } from "@/lib/format";
import type { Area, Habit } from "@/lib/types";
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

/** Logs a habit so many times on a day. At none its details go too, so there's a way back. */
function useMark(habit: Habit, day: Day) {
	const { mark, noteHabit } = useTrack();
	const { id, name } = habit;
	return (next: number, onSuccess?: () => void) => {
		const count = habit.entries[day] ?? 0;
		const note = habit.notes[day] ?? "";
		const minutes = habit.minutes[day] ?? 0;
		mark.mutate({ id, day, count: next }, { onSuccess });
		const lost = [note && "note", minutes && "time"].filter(Boolean);
		if (!next && lost.length)
			toast(`Removed the ${lost.join(" and ")} on ${name} too`, {
				action: {
					label: "Undo",
					onClick: () => {
						mark.mutate({ id, day, count });
						noteHabit.mutate({ id, day, note, minutes });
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

/** What was said about something that was done: how long it took, then a note. */
export const Details = ({
	minutes,
	note,
}: {
	minutes?: number | null;
	note?: string | null;
}) => (
	<>
		{!!minutes && (
			<b className="font-semibold text-foreground">{duration(minutes)}</b>
		)}
		{!!minutes && note && " · "}
		{note}
	</>
);

/**
 * A habit in its area's folder. Once it's done, how long it took and a note can go with it. A slip
 * has room for what set it off right there.
 */
export function HabitRow({
	habit,
	day,
	onEdit,
}: {
	habit: Habit;
	day: Day;
	/** Opens the form for the details. */
	onEdit: () => void;
}) {
	const mark = useMark(habit, day);
	const { name } = habit;
	const count = habit.entries[day] ?? 0;
	const minutes = habit.minutes[day];
	const note = habit.notes[day];
	const isStop = habit.kind === "stop";
	const hasMore = count > 0 && (isStop || !!minutes || !!note);
	// A plain tick can be tapped anywhere on the line.
	const isPlain = !isStop && !isCounted(habit);
	return (
		<li className={cn(rowClass, "relative")}>
			<div className={cn("min-w-0 flex-1", hasMore && "pt-3 pb-1.5")}>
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
				{count > 0 && !hasMore && (
					<button
						type="button"
						aria-haspopup="dialog"
						aria-label={`Add how long or a note to ${name}`}
						onClick={onEdit}
						// Small, but it can be tapped as easily as the rest.
						className="relative z-1 ml-2 inline-grid size-5 place-items-center align-[-0.2em] text-(--soft) before:absolute before:-inset-3"
					>
						<PencilIcon className="size-3.5" />
					</button>
				)}
				{hasMore &&
					(isStop ? (
						<NoteField key={day} habit={habit} day={day} />
					) : (
						<button
							type="button"
							aria-haspopup="dialog"
							onClick={onEdit}
							className="wrap-anywhere relative z-1 block min-h-8 w-full whitespace-pre-line py-1 text-left text-(--soft) text-base leading-normal"
						>
							<span className="sr-only">Edit the details of {name}: </span>
							<Details minutes={minutes} note={note} />
						</button>
					))}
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

/** How long a habit took on a day, and a note on it. */
export function HabitDayForm({
	habit,
	area,
	day,
	onDone,
}: {
	habit: Habit;
	area?: Area;
	day: Day;
	onDone: () => void;
}) {
	const { noteHabit } = useTrack();
	const [minutes, setMinutes] = useState(habit.minutes[day] ?? 0);
	const [note, setNote] = useState(habit.notes[day] ?? "");
	return (
		<form
			className="grid gap-5"
			onSubmit={(event) => {
				event.preventDefault();
				noteHabit.mutate({ id: habit.id, day, note, minutes });
				onDone();
			}}
		>
			<HowLong value={minutes} onChange={setMinutes} hex={areaHex(area)} />
			<div className="grid gap-1.5">
				<label htmlFor="habit-note">Note</label>
				<textarea
					id="habit-note"
					value={note}
					onChange={(event) => setNote(event.target.value)}
					placeholder="Optional"
					rows={3}
					maxLength={500}
					className={textareaClass}
				/>
			</div>
			<Button type="submit">Save</Button>
		</form>
	);
}

/** What set off a slip, if they want to say. Saves itself shortly after they stop typing. */
function NoteField({ habit, day }: { habit: Habit; day: Day }) {
	const { mutate } = useTrack().noteHabit;
	const { id, name } = habit;
	const saved = habit.notes[day] ?? "";
	const [note, setNote] = useState(saved);
	const changed = note.trim() !== saved;
	useEffect(() => {
		if (!changed) return;
		const timer = setTimeout(() => mutate({ id, day, note }), 700);
		return () => clearTimeout(timer);
	}, [changed, note, id, day, mutate]);
	return (
		<textarea
			value={note}
			onChange={(event) => setNote(event.target.value)}
			// Leaving, for another page or a closed folder, can't wait for the timer.
			onBlur={() => changed && mutate({ id, day, note })}
			aria-label={`What set it off? ${name}`}
			placeholder="What set it off?"
			rows={2} // where it can't grow with what's typed
			maxLength={500}
			className="field-sizing-content relative z-1 block min-h-8 w-full resize-none bg-transparent py-1 text-base text-(--soft) outline-none placeholder:text-(--soft)"
		/>
	);
}
