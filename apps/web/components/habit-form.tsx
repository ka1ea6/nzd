import {
	type Day,
	FIRST_DAY,
	type Kind,
	MAX_WEIGHT,
	PERIODS,
	type Period,
} from "@nzd/db/rules";
import { useState } from "react";
import { toast } from "sonner";
import { Cards, HowOften, Pills, selectClass } from "@/components/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { HEX } from "@/lib/colors";
import type { Area, Habit } from "@/lib/types";
import { useTrack } from "@/lib/use-track";

export const kinds: { value: Kind; label: string; color: string }[] = [
	{ value: "keep", label: "Keep doing", color: HEX.green },
	{ value: "stop", label: "Stop doing", color: "#ff9c94" },
];
const WEIGHTS = Array.from({ length: MAX_WEIGHT }, (_, i) => i + 1);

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
	const [period, setPeriod] = useState<Period>(habit?.period ?? "day");
	const [times, setTimes] = useState(String(habit?.target ?? 1));
	const [weight, setWeight] = useState(habit?.weight ?? 1);
	const [since, setSince] = useState(habit?.since ?? today);

	const target = Math.trunc(Number(times));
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
					onChange={(k) => {
						setKind(k);
						// Every day becomes not at all, and back.
						if (period === "day") setTimes(k === "keep" ? "1" : "0");
					}}
					options={kinds}
				/>
			)}

			<div>
				<HowOften
					kind={kind}
					period={period}
					times={times}
					onChange={(p, n) => {
						setPeriod(p);
						setTimes(n);
					}}
					periods={PERIODS}
				/>
				{rescheduled && (
					<p role="status" className="mt-2 text-base">
						This starts a new streak from today. Your history stays.
					</p>
				)}
			</div>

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
						{target === 0 ? "Clean since" : "Counting from"}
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
