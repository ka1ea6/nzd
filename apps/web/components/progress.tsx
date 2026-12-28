"use client";

import {
	addDays,
	type Day,
	dayStreaks,
	daysBetween,
	doneByDay,
	habitRecord,
	periodStart,
	stepsByDay,
	stepsByWeekday,
	sumSteps,
} from "@nzd/db/rules";
import Link from "next/link";
import { useState } from "react";
import { Back } from "@/components/back";
import { Year } from "@/components/calendar";
import { Pills } from "@/components/fields";
import { AllGraph, AreaGraph, minus, net, slotsOf } from "@/components/graphs";
import { HabitRecord } from "@/components/habit-record";
import { OneOffs } from "@/components/one-offs";
import { buttonVariants } from "@/components/ui/button";
import { areaHex } from "@/lib/colors";
import { useDates } from "@/lib/dates";
import {
	dayCalendar,
	describePause,
	describeWhy,
	habitStart,
} from "@/lib/describe";
import { dayHref, GRAPHS, type Graph, RANGES, type Range } from "@/lib/format";
import type { Area } from "@/lib/types";
import { useLocalDay } from "@/lib/use-local-day";
import { useTracked } from "@/lib/use-track";
import { cn } from "@/lib/utils";

/** What each range is called, and what one bar in it is. */
const SPANS = {
	week: { last: "last 7 days", unit: "day" },
	month: { last: "last 4 weeks", unit: "day" },
	"3 months": { last: "last 12 weeks", unit: "week" },
	year: { last: "last 12 months", unit: "month" },
} as const satisfies Record<Range, unknown>;

const later = (a: Day, b: Day) => (a > b ? a : b);
const versus = (now: number, then: number) =>
	now === then
		? "Same as before that"
		: `${now > then ? "Up" : "Down"} from ${minus(then)}`;

/** Kept in a cookie, so the page comes back the way it was left. */
function remember(name: "graph" | "range", value: string) {
	// biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API isn't in every browser.
	document.cookie = `${name}=${value};path=/;max-age=31536000;samesite=lax`;
}

/** The cookie again, for when the browser still had the page from before it changed. */
const recall = <T extends string>(
	name: "graph" | "range",
	options: readonly T[],
	saved: T,
) =>
	typeof document === "undefined"
		? saved
		: (options.find((o) =>
				document.cookie.split("; ").includes(`${name}=${o}`),
			) ?? saved);

/** Everything there is to know about how it's going, good or bad. */
export function Progress({
	today,
	joined,
	year,
	created,
	range: savedRange,
	graph: savedGraph,
}: {
	today: Day;
	joined: Day;
	year: number;
	/** The day each habit was added. */
	created: Record<string, Day>;
	range: Range;
	graph: Graph;
}) {
	useLocalDay(today);
	const data = useTracked();
	const dates = useDates();
	const [range, setRange] = useState(() => recall("range", RANGES, savedRange));
	const [graph, setGraph] = useState(() => recall("graph", GRAPHS, savedGraph));
	const done = doneByDay(data);
	const steps = stepsByDay(data);
	const calendar = dayCalendar(data, joined, today);
	const { start } = calendar;
	const { current, longest } = dayStreaks(new Set(Object.keys(done)), today);

	const { last, unit } = SPANS[range];
	const slots = slotsOf(range, today, dates);
	const from = slots[0]?.from ?? today;
	// The same number of days just before, to compare with.
	const before = addDays(from, -daysBetween(from, today) - 1);
	const isOld = start <= before;
	const lately = net(sumSteps(steps, from, today));
	// Today isn't a zero until it's over.
	const zeros = (a: Day, b: Day) => {
		let n = 0;
		for (let d = later(a, start); d <= b; d = addDays(d, 1))
			if (!done[d] && d < today) n++;
		return n;
	};

	// Weekdays take longer to tell apart, so they look back 12 weeks at least.
	const since = later([from, addDays(today, -84)].sort()[0] ?? from, start);
	const weekdays = stepsByWeekday(steps, since, addDays(today, -1));
	const weekdayAt = (n: number) =>
		dates.weekday(addDays(periodStart(today, "week"), weekdays.indexOf(n)));
	// Fewer than four of each day is a guess.
	const isKnown = daysBetween(since, today) >= 28;

	const facts = [
		{
			label: "Days without a zero",
			value: current,
			note: !longest
				? "One thing today starts it"
				: current === longest
					? "Your longest yet"
					: `Your longest was ${longest}`,
		},
		{
			label: "Steps",
			value: lately,
			note: isOld
				? versus(lately, net(sumSteps(steps, before, addDays(from, -1))))
				: `In the ${last}`,
		},
		{
			label: "Zeros",
			value: zeros(from, today),
			note: isOld
				? versus(zeros(from, today), zeros(before, addDays(from, -1)))
				: `In the ${last}`,
		},
		{
			label: "Strongest day",
			value: isKnown ? weekdayAt(Math.max(...weekdays)) : "Not sure yet",
			note: isKnown
				? `Weakest is ${weekdayAt(Math.min(...weekdays))}`
				: "It takes 4 weeks to tell",
		},
	];

	const isUsed = (area?: Area) =>
		[...data.habits, ...data.wins, ...data.setbacks].some(
			(x) => x.areaId === (area?.id ?? null),
		);
	const areas = [...data.areas, ...(isUsed() ? [undefined] : [])];

	const habits = data.habits
		.filter((h) => !h.archived)
		.map((habit) => ({
			habit,
			area: data.areas.find((a) => a.id === habit.areaId),
			began: habitStart(habit, created[habit.id] ?? today),
			...habitRecord(habit, created[habit.id] ?? today, today, from),
		}))
		// The weakest first, and the ones with nothing to count yet last.
		.sort((a, b) => a.hits / a.total - b.hits / b.total || b.total - a.total)
		.sort((a, b) => Number(!a.total) - Number(!b.total));

	return (
		<>
			{/* On a phone it's one of the tabs. */}
			<div className="max-sm:hidden">
				<Back />
			</div>
			<div className="mt-4 flex flex-wrap items-end sm:mt-5 justify-between gap-x-8 gap-y-6">
				<h1>Your progress</h1>
				<fieldset className="w-full sm:w-96">
					<legend className="sr-only">How far back to look</legend>
					<Pills
						name="range"
						value={range}
						onChange={(next) => {
							setRange(next);
							remember("range", next);
						}}
						options={RANGES}
					/>
				</fieldset>
			</div>

			<dl className="mt-4 grid grid-cols-2 gap-2.5 sm:mt-7 sm:gap-3 md:grid-cols-4">
				{facts.map(({ label, value, note }) => (
					<div key={label} className="flex flex-col rounded-xl bg-muted p-4">
						<dt className="text-muted-foreground text-sm">{label}</dt>
						<dd className="mt-auto pt-3">
							<span
								className={cn(
									"block font-bold leading-none tracking-tight",
									typeof value === "number" ? "text-4xl" : "text-2xl",
								)}
							>
								{typeof value === "number" ? minus(value) : value}
							</span>
							<span className="mt-2 block text-sm leading-snug">{note}</span>
						</dd>
					</div>
				))}
			</dl>

			{areas.length > 0 && (
				<section className="mt-12" aria-labelledby="areas">
					<div className="mb-4 flex items-end justify-between gap-4">
						<div>
							<h2 id="areas">Areas</h2>
							<p className="mt-1.5 text-muted-foreground">
								{graph === "bars"
									? `Steps each ${unit}. Red is steps back.`
									: `Steps each ${unit}, less the steps back.`}
							</p>
						</div>
						<fieldset className="w-36 shrink-0">
							<legend className="sr-only">Show graphs as</legend>
							<Pills
								name="graph"
								value={graph}
								onChange={(next) => {
									setGraph(next);
									remember("graph", next);
								}}
								options={GRAPHS}
							/>
						</fieldset>
					</div>
					{areas.length > 1 && (
						<AllGraph
							key={range}
							areas={areas}
							data={data}
							slots={slots}
							graph={graph}
						/>
					)}
					<div className="grid gap-3 md:grid-cols-2">
						{areas.map((area) => (
							<AreaGraph
								key={`${area?.id} ${range}`}
								area={area}
								data={data}
								slots={slots}
								before={before}
								today={today}
								graph={graph}
							/>
						))}
					</div>
				</section>
			)}

			{habits.length > 0 && (
				<section className="mt-12" aria-labelledby="habits">
					<h2 id="habits">Habits, weakest first</h2>
					<p className="mt-1.5 mb-2 text-muted-foreground">
						How often you hit the target in the {last}.
					</p>
					<ul>
						{habits.map(({ habit, area, began, hits, total }) => {
							const looked = later(began, from);
							const why =
								describePause(habit, today, dates) ??
								describeWhy(habit, { hits, total }, looked, today, dates);
							return (
								<HabitRecord
									key={habit.id}
									habit={habit}
									hits={hits}
									total={total}
									hex={areaHex(area)}
									note={why}
								/>
							);
						})}
					</ul>
				</section>
			)}

			<section aria-label="Your year" className="tile ink mt-12 p-5! sm:p-8!">
				<div className="mb-7 flex items-center justify-between gap-4">
					<h2 className="text-2xl">{year}</h2>
					<div className="flex gap-2">
						{start < dates.yearStart(year) && (
							<Link
								href={`?year=${year - 1}`}
								scroll={false}
								className={buttonVariants({ variant: "outline", size: "sm" })}
							>
								See {year - 1}
							</Link>
						)}
						{year < dates.year(today) && (
							<Link
								href={`?year=${year + 1}`}
								scroll={false}
								className={buttonVariants({ variant: "outline", size: "sm" })}
							>
								See {year + 1}
							</Link>
						)}
					</div>
				</div>
				<Year year={year} dates={dates} {...calendar} />
			</section>

			<OneOffs
				title={`What you wrote down in ${year}`}
				dates={dates}
				wins={data.wins.filter((w) => dates.year(w.day) === year)}
				areas={data.areas}
				href={(day) => dayHref(day, today)}
			/>
		</>
	);
}
