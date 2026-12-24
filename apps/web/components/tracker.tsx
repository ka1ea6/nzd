"use client";

import {
	areaStreak,
	type Day,
	doneByDay,
	due,
	stepsByDay,
} from "@nzd/db/rules";
import { useSuspenseQuery } from "@tanstack/react-query";
import { PencilIcon, Share2Icon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AreaForm } from "@/components/area-form";
import { Week } from "@/components/calendar";
import { HabitChip } from "@/components/habit-chip";
import { HabitForm } from "@/components/habit-form";
import { YearRecord } from "@/components/record";
import { Sheet } from "@/components/reveal";
import { ShareForm } from "@/components/share";
import { WinChip, WinForm } from "@/components/wins";
import { areaHex, dayFills, tint } from "@/lib/colors";
import { longDay, plural, signed } from "@/lib/format";
import { useTRPC } from "@/lib/trpc/client";
import type { Area, Habit } from "@/lib/types";
import { useLocalDay } from "@/lib/use-local-day";
import { cn } from "@/lib/utils";

type Panel =
	| { form: "habit"; areaId: string | null }
	| { form: "area"; area?: Area }
	| { form: "share"; area: Area };

function panelTitle(panel: Panel) {
	if (panel.form === "habit") return "Add a habit";
	if (panel.form === "share") return `Share ${panel.area.name}`;
	return panel.area ? "Edit area" : "Add an area";
}

/** The day's counter in words. */
function headline(
	{ forward, back } = { forward: 0, back: 0 },
	isToday: boolean,
) {
	const net = forward - back;
	const when = isToday ? " today" : "";
	if (net)
		return `${plural(Math.abs(net), "step")} ${net > 0 ? "forward" : "back"}${when}`;
	if (forward) return `Back where you started${when}`;
	return isToday ? "Take a step forward today" : "A zero day";
}

/** Close to missing its target. Ignores today's own ticks, so rows don't move as you tap them. */
function atRisk(habit: Habit, day: Day) {
	const { [day]: _, ...entries } = habit.entries;
	const left = due({ ...habit, entries }, day);
	return !!left && left.spare >= 0 && left.spare <= 1;
}

/** One day, today or earlier: what was done in each area, and the record below it. */
export function Tracker({
	today,
	day,
	joined,
}: {
	today: Day;
	day: Day;
	joined: Day;
}) {
	useLocalDay(today);
	const trpc = useTRPC();
	const { data } = useSuspenseQuery(trpc.tracked.queryOptions());
	const [panel, setPanel] = useState<Panel>();
	const [open, setOpen] = useState(false);
	const show = (next: Panel) => {
		setPanel(next);
		setOpen(true);
	};
	const close = () => setOpen(false);

	const done = doneByDay(data);
	const fills = dayFills(data);
	const steps = stepsByDay(data);
	const count = done[day] ?? 0;
	const isToday = day === today;
	// Nothing added or logged yet.
	const isNew =
		isToday && !data.areas.length && !data.habits.length && !data.wins.length;
	// Days before you joined aren't zeros, unless you filled in something earlier.
	const start = [joined, ...Object.keys(done)].reduce((a, b) =>
		a < b ? a : b,
	);
	const calendar = {
		today,
		start,
		day,
		mark: (d: Day) => {
			const n = done[d] ?? 0;
			const { forward = 0, back = 0 } = steps[d] ?? {};
			const score = forward - back;
			if (n > 0)
				return {
					score,
					fill: fills[d],
					label: `${n} done, counter at ${signed(score)}`,
				};
			return d === today
				? { score, label: "nothing yet" }
				: { score, missed: true, label: "zero day" };
		},
	};

	// Archived habits still show on the days they were done.
	const habits = data.habits.filter(
		(h) =>
			h.entries[day] ||
			(!h.archived && (h.kind === "keep" || (h.since && h.since <= day))),
	);
	if (isToday)
		habits.sort((a, b) => Number(atRisk(b, day)) - Number(atRisk(a, day)));

	const block = (name: string, area?: Area) => {
		const areaId = area?.id ?? null;
		const streak = area ? areaStreak(data, area.id, day) : 0;
		return (
			<section
				key={areaId}
				aria-label={name}
				className="tile flex flex-col"
				style={tint(areaHex(area))}
			>
				<div className="mb-3 flex min-h-8 items-center gap-3">
					<h2 className="wrap-anywhere">{name}</h2>
					<span className="ml-auto text-right text-sm leading-tight">
						{streak > 0 && `${plural(streak, "week")} in a row`}
					</span>
					{area && (
						<div className="-mr-1.5 flex shrink-0">
							<button
								type="button"
								aria-label={`Share the area ${name}`}
								onClick={() => show({ form: "share", area })}
								className="grid size-9 place-items-center rounded-lg"
							>
								<Share2Icon className="size-4" />
							</button>
							<button
								type="button"
								aria-label={`Edit the area ${name}`}
								onClick={() => show({ form: "area", area })}
								className="grid size-9 place-items-center rounded-lg"
							>
								<PencilIcon className="size-4" />
							</button>
						</div>
					)}
				</div>
				<ul className="chips">
					{habits
						.filter((h) => h.areaId === areaId)
						.map((habit) => (
							<HabitChip
								key={habit.id}
								habit={habit}
								day={day}
								isToday={isToday}
							/>
						))}
					{data.wins
						.filter((w) => w.day === day && w.areaId === areaId)
						.map((win) => (
							<WinChip key={win.id} win={win} />
						))}
					<li>
						<button
							type="button"
							aria-label={`Add a habit to ${name}`}
							onClick={() => show({ form: "habit", areaId })}
							className="size-full min-h-18 rounded-[0.875rem] border-2 border-foreground/40 border-dashed font-medium hover:border-foreground"
						>
							Add habit
						</button>
					</li>
				</ul>
				<div className="mt-auto">
					<WinForm
						key={day}
						areaId={areaId}
						day={day}
						label={area ? `Something you did for ${name}` : "Something you did"}
					/>
				</div>
			</section>
		);
	};

	return (
		<>
			<div className="grid items-end gap-x-12 gap-y-6 pt-4 pb-7 md:grid-cols-[1fr_25rem] md:pt-8 md:pb-9">
				<div aria-live="polite">
					<h1>
						{isNew ? "What are you working on?" : headline(steps[day], isToday)}
					</h1>
					<p className="mt-3 text-lg text-muted-foreground leading-snug">
						{isNew ? (
							"Name one part of your life. It gets its own colour and its own streak."
						) : (
							<>
								{longDay(day)}
								{count > 0
									? steps[day]?.back
										? `. ${steps[day].forward} forward, ${steps[day].back} back.`
										: ""
									: isToday
										? ". One thing is enough."
										: ". If you did something and forgot to log it, add it here."}
							</>
						)}
						{!isToday && (
							<>
								{" "}
								<Link href="/app" className="whitespace-nowrap text-foreground">
									Back to today
								</Link>
							</>
						)}
					</p>
				</div>
				{!isNew && <Week {...calendar} />}
			</div>

			{isNew ? (
				<div className="grid items-start gap-x-12 gap-y-10 md:grid-cols-2">
					<div className="tile sm:p-6!">
						<AreaForm areas={data.areas} onDone={close} />
					</div>
					<div>
						<h2>Or write down one thing you did today</h2>
						<WinForm areaId={null} day={day} label="Something you did" />
					</div>
				</div>
			) : (
				<div className="grid gap-3 md:grid-cols-2 md:gap-4">
					{data.areas.map((area) => block(area.name, area))}
					{block(data.areas.length ? "Everything else" : "What you did")}
					<button
						type="button"
						onClick={() => show({ form: "area" })}
						className={cn(
							"min-h-20 rounded-xl border-2 border-input border-dashed font-bold text-xl hover:border-foreground",
							data.areas.length % 2 === 1 && "md:col-span-2",
						)}
					>
						Add an area
					</button>
				</div>
			)}

			{!isNew && <YearRecord data={data} done={done} calendar={calendar} />}

			<Sheet
				open={open}
				onOpenChange={setOpen}
				title={panel ? panelTitle(panel) : ""}
			>
				{panel?.form === "habit" && (
					<HabitForm
						areaId={panel.areaId}
						areas={data.areas}
						today={today}
						onDone={close}
					/>
				)}
				{panel?.form === "share" && (
					<ShareForm what={{ areaId: panel.area.id }} />
				)}
				{panel?.form === "area" && (
					<AreaForm area={panel.area} areas={data.areas} onDone={close} />
				)}
			</Sheet>
		</>
	);
}
