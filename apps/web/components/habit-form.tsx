import {
	type Day,
	FIRST_DAY,
	type Kind,
	MAX_TARGET,
	MAX_WEIGHT,
	type Period,
} from "@nzd/db/rules";
import { useState } from "react";
import { toast } from "sonner";
import { Cards, Pills, selectClass } from "@/components/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Area, Habit } from "@/lib/types";
import { useTrack } from "@/lib/use-track";

export const kinds: { value: Kind; label: string; hint: string }[] = [
	{ value: "keep", label: "Keep doing", hint: "Tick it when you do it" },
	{ value: "stop", label: "Stop doing", hint: "Log it when you slip" },
];
/** The choice without a number: every day, or not at all. Everything else is N times a period. */
type Often = "simple" | Period;
const options: Record<Kind, Record<Often, string>> = {
	keep: {
		simple: "Every day",
		day: "times a day",
		week: "times a week",
		month: "times a month",
		year: "times a year",
	},
	stop: {
		simple: "Not at all",
		day: "times a day at most",
		week: "times a week at most",
		month: "times a month at most",
		year: "times a year at most",
	},
};
const WEIGHTS = Array.from({ length: MAX_WEIGHT }, (_, i) => i + 1);
const simpleTarget = { keep: 1, stop: 0 };
const isSimple = (h: Habit) =>
	h.period === "day" && h.target === simpleTarget[h.kind];

export function HabitForm({
	habit,
	areaId,
	areas,
	today,
	onDone,
}: {
	habit?: Habit;
	areaId: string | null;
	areas: Area[];
	today: Day;
	onDone: () => void;
}) {
	const { addHabit, updateHabit, archiveHabit } = useTrack();
	const [name, setName] = useState(habit?.name ?? "");
	const [area, setArea] = useState(areaId ?? "");
	const [kind, setKind] = useState<Kind>(habit?.kind ?? "keep");
	const [often, setOften] = useState<Often>(
		habit && !isSimple(habit) ? habit.period : "simple",
	);
	const [times, setTimes] = useState(String(habit?.target || 3));
	const [weight, setWeight] = useState(habit?.weight ?? 1);
	const [since, setSince] = useState(habit?.since ?? today);

	const period = often === "simple" ? "day" : often;
	const target =
		often === "simple" ? simpleTarget[kind] : Math.trunc(Number(times));
	const rescheduled =
		!!habit && (habit.period !== period || habit.target !== target);
	const pending =
		addHabit.isPending || updateHabit.isPending || archiveHabit.isPending;

	function save() {
		const fields = {
			name,
			areaId: area || null,
			kind,
			target,
			period,
			weight,
			// A new schedule starts a new streak. Otherwise "keep" counts the whole history.
			since: rescheduled
				? today
				: kind === "stop"
					? since
					: (habit?.since ?? null),
		};
		if (habit)
			updateHabit.mutate(
				{ id: habit.id, habit: fields },
				{ onSuccess: onDone },
			);
		else addHabit.mutate(fields, { onSuccess: onDone });
	}

	return (
		<form
			className="grid gap-5"
			onSubmit={(event) => {
				event.preventDefault();
				save();
			}}
		>
			<div className="grid gap-1.5">
				<label htmlFor="habit-name">Name</label>
				<Input
					id="habit-name"
					value={name}
					onChange={(event) => setName(event.target.value)}
					required
					maxLength={60}
					autoComplete="off"
				/>
			</div>

			{/* A tick and a slip are stored alike, so the type is fixed once there's history. */}
			{!habit && (
				<Cards
					legend="Do you want to"
					name="kind"
					value={kind}
					onChange={setKind}
					options={kinds}
				/>
			)}

			<fieldset>
				<legend className="mb-1.5">How often</legend>
				<div className="flex gap-2.5">
					{often !== "simple" && (
						<Input
							type="number"
							aria-label="How many times"
							className="w-24"
							value={times}
							onChange={(event) => setTimes(event.target.value)}
							required
							min={1}
							max={kind === "keep" ? MAX_TARGET[period] : 999}
						/>
					)}
					<select
						aria-label="How often"
						className={selectClass}
						value={often}
						onChange={(event) => setOften(event.target.value as Often)}
					>
						{Object.entries(options[kind]).map(([value, label]) => (
							<option key={value} value={value}>
								{label}
							</option>
						))}
					</select>
				</div>
				{rescheduled && (
					<p role="status" className="mt-2 text-base">
						This starts a new streak from today. Your history stays.
					</p>
				)}
			</fieldset>

			{/* A new habit is worth 1 and goes in the block it was added from. Both can be edited. */}
			{habit && (
				<fieldset aria-describedby="habit-weight">
					<legend className="mb-1.5">How many steps it’s worth</legend>
					<Pills
						name="weight"
						value={weight}
						onChange={setWeight}
						options={WEIGHTS}
					/>
					<p id="habit-weight" className="mt-2 text-muted-foreground text-sm">
						{kind === "keep"
							? `A day you do it goes up by ${weight}.`
							: `A day you ${target === 0 ? "slip" : "log one"} goes down by ${weight}.`}
						{weight !== habit.weight && " Past days change too."}
					</p>
				</fieldset>
			)}

			{kind === "stop" && !rescheduled && (
				<div className="grid gap-1.5">
					<label htmlFor="habit-since">
						{often === "simple" ? "Clean since" : "Counting from"}
					</label>
					<Input
						id="habit-since"
						type="date"
						value={since}
						onChange={(event) => setSince(event.target.value)}
						required
						min={FIRST_DAY}
						max={today}
					/>
				</div>
			)}

			{habit && areas.length > 0 && (
				<div className="grid gap-1.5">
					<label htmlFor="habit-area">Area</label>
					<select
						id="habit-area"
						className={selectClass}
						value={area}
						onChange={(event) => setArea(event.target.value)}
					>
						{areas.map((a) => (
							<option key={a.id} value={a.id}>
								{a.name}
							</option>
						))}
						<option value="">Everything else</option>
					</select>
				</div>
			)}

			<Button type="submit" disabled={pending}>
				{habit ? "Save" : "Add habit"}
			</Button>
			{habit && (
				<p className="text-sm text-muted-foreground">
					<Button
						variant="link"
						disabled={pending}
						onClick={() =>
							archiveHabit.mutate(
								{ id: habit.id },
								{
									onSuccess: () => {
										toast(`Archived ${habit.name}`);
										onDone();
									},
								},
							)
						}
					>
						Archive this habit
					</Button>
					<br />
					Past days keep it. Add the same name again to bring it back.
				</p>
			)}
		</form>
	);
}
