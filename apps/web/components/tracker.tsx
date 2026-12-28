"use client";

import { Collapsible } from "@base-ui/react/collapsible";
import {
	areaAsHabit,
	type Day,
	dayStreaks,
	doneByDay,
	due,
	habitStreak,
	isSafe,
	type Kind,
	nextMilestone,
	stepsByDay,
} from "@nzd/db/rules";
import { useQuery } from "@tanstack/react-query";
import { ChevronRightIcon, MinusIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AreaForm } from "@/components/area-form";
import { Back } from "@/components/back";
import { DayAndWeek } from "@/components/calendar";
import { MyChallenges } from "@/components/challenges";
import { NextMilestoneRow } from "@/components/goals";
import { HabitForm } from "@/components/habit-form";
import { HabitDayForm, HabitRow } from "@/components/habit-row";
import { type Entry, LogForm, LogRow, withUnticked } from "@/components/log";
import { isForNow, notFrom, PlanRow, wasDoneOn } from "@/components/plan-card";
import { Plans, plannedOn } from "@/components/plans";
import { Sheet } from "@/components/reveal";
import { Flame, StreakButton } from "@/components/streak";
import { Button, buttonVariants } from "@/components/ui/button";
import { WinForm, WinLine, WinRow } from "@/components/wins";
import { areaHex, tint } from "@/lib/colors";
import { useDates } from "@/lib/dates";
import { dayCalendar } from "@/lib/describe";
import { areaHref, LIST_STALE, plural } from "@/lib/format";
import { useTRPC } from "@/lib/trpc/client";
import type { Area, Habit } from "@/lib/types";
import { useLocalDay } from "@/lib/use-local-day";
import { useTracked } from "@/lib/use-track";

type Panel =
	| { form: "habit"; areaId: string | null }
	| { form: "area" | "setback" }
	| { form: "details"; habit: Habit }
	| { form: "edit"; entry: Entry; done: boolean; back: boolean };

const TITLES = {
	habit: "Add a habit",
	area: "Add an area",
	setback: "Log a step back",
	edit: "Edit",
};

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

/** One day, today or earlier: what was done in each area, and a way to the year. */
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
	const dates = useDates();
	const data = useTracked();
	const isToday = day === today;
	const { data: all } = useQuery({
		...trpc.challenges.list.queryOptions({ today }),
		enabled: isToday,
		staleTime: LIST_STALE,
	});
	const challenges = (isToday && all ? all : [])
		.filter((c) => c.endsOn >= today && (c.joined || c.isMine || c.invited))
		// The ones that are running first.
		.sort((a, b) => a.startsOn.localeCompare(b.startsOn));
	const [panel, setPanel] = useState<Panel>();
	const [open, setOpen] = useState(false);
	const show = (next: Panel) => {
		setPanel(next);
		setOpen(true);
	};
	const close = () => setOpen(false);

	const done = doneByDay(data);
	const count = done[day] ?? 0;
	const steps = stepsByDay(data)[day];
	const { current, longest } = dayStreaks(new Set(Object.keys(done)), today);
	// Nothing added or logged yet.
	const isNew =
		isToday &&
		!data.areas.length &&
		!data.habits.length &&
		!data.wins.length &&
		!data.setbacks.length &&
		!data.unticked.wins.length &&
		!data.unticked.setbacks.length &&
		!data.plans.length &&
		!data.goals.length;

	const hint = isNew
		? "Name one part of your life. It gets its own colour and its own streak."
		: !count
			? !isToday && "If you did something and forgot to log it, add it below."
			: steps?.back
				? `${steps.forward} forward, ${steps.back} back.`
				: null;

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
		const inside = habits.filter(
			(h) =>
				h.areaId === areaId &&
				// One made for a challenge is under Challenges instead.
				(area ||
					!challenges.some((c) => c.habitId === h.id && c.startsOn <= today)),
		);
		const isHere = (entry: Entry) =>
			entry.day === day && entry.areaId === areaId;
		const plans = data.plans.filter(
			(p) =>
				p.areaId === areaId &&
				(wasDoneOn(p, data.wins, day) || (isToday && isForNow(p, today))),
		);
		const wins = notFrom(
			withUnticked(data.wins, data.unticked.wins, isHere),
			plans,
		);
		// The rest are from a milestone, or a plan that moved to another area.
		const own = notFrom(wins, data.plans);
		const setbacks = withUnticked(
			data.setbacks,
			data.unticked.setbacks,
			isHere,
		);
		const goals = data.goals.filter(
			(g) => isToday && g.areaId === areaId && nextMilestone(g),
		);
		// Things outside any area only take up room when there are some.
		if (
			!area &&
			data.areas.length &&
			!inside.length &&
			!plans.length &&
			!wins.length &&
			!setbacks.length &&
			!goals.length
		)
			return null;
		const rows = (kind: Kind) =>
			inside
				.filter((h) => h.kind === kind)
				.map((habit) => (
					<HabitRow
						key={habit.id}
						habit={habit}
						day={day}
						onEdit={() => show({ form: "details", habit })}
					/>
				));
		const asHabit = area && areaAsHabit(data, area.id);
		return (
			<Collapsible.Root
				key={areaId}
				className="folder"
				style={tint(areaHex(area))}
			>
				<h2>
					<Collapsible.Trigger className="group flex min-h-16 w-full items-center justify-between gap-3 px-5 text-left">
						<span className="wrap-anywhere min-w-0 flex-1">{name}</span>
						{asHabit && (
							<Flame
								run={habitStreak(asHabit, day)}
								period="day"
								safe={isSafe(asHabit, day)}
							/>
						)}
						<ChevronRightIcon className="size-5 shrink-0 transition-transform duration-300 group-data-panel-open:rotate-90 motion-reduce:transition-none" />
					</Collapsible.Trigger>
				</h2>
				<Collapsible.Panel className="h-(--collapsible-panel-height) overflow-hidden px-5 transition-[height] duration-300 ease-in-out data-ending-style:h-0 data-starting-style:h-0 motion-reduce:transition-none">
					<ul className="divide-y divide-foreground/20 border-foreground/20 border-y">
						{rows("keep")}
						{plans.map((plan) => (
							<PlanRow
								key={plan.id}
								plan={plan}
								areas={data.areas}
								wins={data.wins}
								day={day}
								today={today}
							/>
						))}
						{wins.map((win) => {
							const milestoneId = data.goals
								.flatMap((g) => g.milestones)
								.find((m) => m.winId === win.id)?.id;
							return milestoneId || !own.includes(win) ? (
								<WinRow key={win.id} win={win} milestoneId={milestoneId} />
							) : (
								<LogRow
									key={win.id}
									entry={win}
									done={win.done}
									onEdit={() =>
										show({
											form: "edit",
											entry: win,
											done: win.done,
											back: false,
										})
									}
								/>
							);
						})}
						{goals.map((goal) => (
							<NextMilestoneRow key={goal.id} goal={goal} today={today} />
						))}
						{rows("stop")}
						{setbacks.map((setback) => (
							<LogRow
								key={setback.id}
								entry={setback}
								done={setback.done}
								back
								onEdit={() =>
									show({
										form: "edit",
										entry: setback,
										done: setback.done,
										back: true,
									})
								}
							/>
						))}
						<WinLine key={day} areaId={areaId} day={day} name={name} />
					</ul>
					<div className="flex min-h-14 items-center justify-between gap-5">
						<Button
							variant="outline"
							size="sm"
							aria-label={`Add a habit to ${name}`}
							onClick={() => show({ form: "habit", areaId })}
						>
							Add a habit
						</Button>
						<Link
							href={areaHref(areaId)}
							className={buttonVariants({
								variant: "outline",
								size: "sm",
								className: "min-w-0 shrink",
							})}
						>
							<span className="truncate">Open {name}</span>
						</Link>
					</div>
				</Collapsible.Panel>
			</Collapsible.Root>
		);
	};

	const myChallenges = (
		<MyChallenges challenges={challenges} habits={data.habits} today={today} />
	);

	return (
		<>
			<div className="pt-4 pb-7 md:pt-8">
				{!isToday && (
					<div className="mb-5">
						<Back />
					</div>
				)}
				<div aria-live="polite">
					<h1>
						{isNew ? "What are you working on?" : headline(steps, isToday)}
					</h1>
					{hint && (
						<p className="mt-3 text-lg text-muted-foreground leading-snug">
							{hint}
						</p>
					)}
				</div>
				{!isNew && (
					<div className="mt-4">
						<DayAndWeek
							{...dayCalendar(data, joined, today)}
							day={day}
							dates={dates}
							planned={(d) => plannedOn(data.plans, d, today).length}
						>
							{isToday && (
								<StreakButton
									run={current}
									longest={longest}
									safe={count > 0}
								/>
							)}
						</DayAndWeek>
					</div>
				)}
			</div>

			{isNew ? (
				<div className="grid items-start gap-x-12 gap-y-10 md:grid-cols-2">
					<div className="tile sm:p-6!">
						<AreaForm areas={data.areas} onDone={close} />
					</div>
					<div>
						<h2>Or write down one thing you did today</h2>
						<div className="mt-4">
							<WinForm areas={[]} day={day} />
						</div>
					</div>
				</div>
			) : (
				<>
					<WinForm key={day} areas={data.areas} day={day} />
					<Button
						variant="outline"
						size="sm"
						className="mt-2.5"
						onClick={() => show({ form: "setback" })}
					>
						<MinusIcon />
						Log a step back
					</Button>
					<div className="mt-8">
						{data.areas.map((area) => block(area.name, area))}
						{block(data.areas.length ? "Everything else" : "What you did")}
					</div>
					<Button
						variant="outline"
						size="sm"
						className="mt-3"
						onClick={() => show({ form: "area" })}
					>
						Add an area
					</Button>
					{isToday && (
						<Plans plans={data.plans} areas={data.areas} today={today} />
					)}
					{isToday && myChallenges}
					<Link
						href="/app/progress"
						className={buttonVariants({
							variant: "outline",
							className: "mt-9",
						})}
					>
						See your progress
					</Link>
				</>
			)}
			{isNew && challenges.length > 0 && myChallenges}

			<Sheet
				open={open}
				onOpenChange={setOpen}
				title={
					panel?.form === "details"
						? panel.habit.name
						: panel
							? TITLES[panel.form]
							: ""
				}
			>
				{panel?.form === "habit" && (
					<HabitForm
						areaId={panel.areaId}
						areas={data.areas}
						today={today}
						onDone={close}
					/>
				)}
				{panel?.form === "details" && (
					<HabitDayForm
						key={panel.habit.id}
						habit={panel.habit}
						area={data.areas.find((a) => a.id === panel.habit.areaId)}
						day={day}
						onDone={close}
					/>
				)}
				{panel?.form === "setback" && (
					<LogForm areas={data.areas} day={day} onDone={close} />
				)}
				{panel?.form === "edit" && (
					<LogForm
						key={panel.entry.id}
						entry={panel.entry}
						done={panel.done}
						back={panel.back}
						areas={data.areas}
						day={day}
						onDone={close}
					/>
				)}
				{panel?.form === "area" && (
					<AreaForm areas={data.areas} onDone={close} />
				)}
			</Sheet>
		</>
	);
}
