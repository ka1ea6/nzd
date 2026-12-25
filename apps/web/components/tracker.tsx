"use client";

import { Collapsible } from "@base-ui/react/collapsible";
import {
	type Day,
	dayStreaks,
	doneByDay,
	due,
	type Kind,
	stepsByDay,
} from "@nzd/db/rules";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AreaDetails } from "@/components/area-details";
import { AreaForm } from "@/components/area-form";
import { Back } from "@/components/back";
import { Week } from "@/components/calendar";
import { MyChallenges } from "@/components/challenges";
import { HabitForm } from "@/components/habit-form";
import { HabitRow } from "@/components/habit-row";
import { Plans, plannedOn } from "@/components/plans";
import { Sheet } from "@/components/reveal";
import { ShareForm } from "@/components/share";
import { Button, buttonVariants } from "@/components/ui/button";
import { WinForm, WinLine, WinRow } from "@/components/wins";
import { areaHex, tint } from "@/lib/colors";
import { useDates } from "@/lib/dates";
import { dayCalendar } from "@/lib/describe";
import { plural } from "@/lib/format";
import { useTRPC } from "@/lib/trpc/client";
import type { Area, Habit } from "@/lib/types";
import { useLocalDay } from "@/lib/use-local-day";

type Panel =
	| { form: "habit"; areaId: string | null }
	| { form: "details"; area?: Area }
	| { form: "area"; area?: Area }
	| { form: "share"; area: Area };

function panelTitle(panel: Panel) {
	if (panel.form === "details") return panel.area?.name ?? "Everything else";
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
	const { data } = useSuspenseQuery(trpc.tracked.queryOptions());
	const isToday = day === today;
	const { data: all } = useQuery({
		...trpc.challenges.list.queryOptions({ today }),
		enabled: isToday,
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

	const count = doneByDay(data)[day] ?? 0;
	const steps = stepsByDay(data)[day];
	const run = dayStreaks(new Set(Object.keys(doneByDay(data))), today).current;
	// Nothing added or logged yet.
	const isNew =
		isToday &&
		!data.areas.length &&
		!data.habits.length &&
		!data.wins.length &&
		!data.plans.length;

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
		const wins = data.wins.filter((w) => w.day === day && w.areaId === areaId);
		// Things outside any area only take up room when there are some.
		if (!area && data.areas.length && !inside.length && !wins.length)
			return null;
		const rows = (kind: Kind) =>
			inside
				.filter((h) => h.kind === kind)
				.map((habit) => <HabitRow key={habit.id} habit={habit} day={day} />);
		return (
			<Collapsible.Root
				key={areaId}
				className="folder"
				style={tint(areaHex(area))}
			>
				<h2>
					<Collapsible.Trigger className="group flex min-h-16 w-full items-center justify-between gap-3 px-5 text-left">
						<span className="wrap-anywhere">{name}</span>
						<ChevronRightIcon className="size-5 shrink-0 transition-transform duration-300 group-data-panel-open:rotate-90 motion-reduce:transition-none" />
					</Collapsible.Trigger>
				</h2>
				<Collapsible.Panel className="h-(--collapsible-panel-height) overflow-hidden px-5 transition-[height] duration-300 ease-in-out data-ending-style:h-0 data-starting-style:h-0 motion-reduce:transition-none">
					<ul className="divide-y divide-foreground/20 border-foreground/20 border-y">
						{rows("keep")}
						{wins.map((win) => (
							<WinRow key={win.id} win={win} />
						))}
						{rows("stop")}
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
						{(area || inside.length > 0) && (
							<Button
								variant="outline"
								size="sm"
								aria-label={`Details for ${name}`}
								onClick={() => show({ form: "details", area })}
							>
								Details
							</Button>
						)}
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
			<div className="grid items-end gap-x-12 gap-y-6 pt-4 pb-7 md:grid-cols-[1fr_25rem] md:pt-8 md:pb-9">
				<div aria-live="polite">
					{!isToday && (
						<div className="mb-5">
							<Back />
						</div>
					)}
					<h1>
						{isNew ? "What are you working on?" : headline(steps, isToday)}
					</h1>
					<p className="mt-3 text-lg text-muted-foreground leading-snug">
						{isNew ? (
							"Name one part of your life. It gets its own colour and its own streak."
						) : (
							<>
								{dates.longDay(day)}
								{count > 0
									? steps?.back
										? `. ${steps.forward} forward, ${steps.back} back.`
										: ""
									: isToday
										? ". One thing is enough."
										: ". If you did something and forgot to log it, add it below."}
							</>
						)}
					</p>
				</div>
				{!isNew && (
					<Week
						{...dayCalendar(data, joined, today)}
						day={day}
						dates={dates}
						planned={(d) => plannedOn(data.plans, d, today).length}
					/>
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
					<div className="mt-8">
						{data.areas.map((area) => block(area.name, area))}
						{block(data.areas.length ? "Everything else" : "What you did")}
					</div>
					{isToday && (
						<Plans plans={data.plans} areas={data.areas} today={today} />
					)}
					{isToday && myChallenges}
					<div className="mt-9 flex flex-wrap items-center gap-2.5">
						{run > 1 && (
							<b className="mr-1.5 text-lg max-sm:mb-1 max-sm:w-full">
								{plural(run, "day")} without a zero
							</b>
						)}
						<Link
							href="/app/progress"
							className={buttonVariants({ variant: "outline" })}
						>
							See your progress
						</Link>
						<Button
							variant="outline"
							className="sm:ml-auto"
							onClick={() => show({ form: "area" })}
						>
							Add an area
						</Button>
					</div>
				</>
			)}
			{isNew && challenges.length > 0 && myChallenges}

			<Sheet
				open={open}
				onOpenChange={setOpen}
				title={panel ? panelTitle(panel) : ""}
			>
				{panel?.form === "details" && (
					<>
						<AreaDetails area={panel.area} data={data} today={today} />
						{panel.area && (
							<div className="mt-4 flex gap-2.5">
								<Button
									variant="outline"
									onClick={() => show({ ...panel, form: "area" })}
								>
									Edit
								</Button>
								<Button
									variant="outline"
									onClick={() =>
										panel.area && show({ form: "share", area: panel.area })
									}
								>
									Share
								</Button>
							</div>
						)}
					</>
				)}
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
