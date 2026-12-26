import { Collapsible } from "@base-ui/react/collapsible";
import { addDays, type Day, FIRST_DAY, periodStart } from "@nzd/db/rules";
import {
	ChevronDownIcon,
	ChevronLeftIcon,
	ChevronRightIcon,
} from "lucide-react";
import Link from "next/link";
import { DayPicker } from "@/components/date-field";
import { buttonVariants } from "@/components/ui/button";
import { ring } from "@/lib/colors";
import { type Dates, dayHref, signed } from "@/lib/format";
import { cn } from "@/lib/utils";

export type Mark = {
	label: string;
	/** A CSS background: the day counted. */
	fill?: string;
	/** The areas that moved, for the ring around it in a week. */
	colors?: string[];
	/** The day was a miss. */
	missed?: boolean;
	slips?: number;
	/** The day's counter. */
	score?: number;
};

type Shared = {
	dates: Dates;
	today: Day;
	/** Days before this can't be missed, so they're blank. */
	start: Day;
	/** The day being looked at. */
	day?: Day;
	mark: (day: Day) => Mark;
	/** Someone else's, so the days don't open. */
	readOnly?: boolean;
};

/** One day. It links to itself, unless it's still to come or from before the start. */
function DaySquare({
	d,
	dates,
	today,
	start,
	day,
	mark,
	readOnly,
}: Shared & { d: Day }) {
	const number = dates.date(d);
	if (d > today || (d < start && d !== day))
		return <span className="day">{number}</span>;
	const { label, fill, missed, slips = 0 } = mark(d);
	const text = `${dates.longDay(d)}: ${label}`;
	const square = {
		className: "day",
		"data-filled": fill ? "" : undefined,
		"data-missed": missed ? "" : undefined,
		"data-slip": slips ? "" : undefined,
		"data-today": d === today && !day ? "" : undefined,
		"aria-label": text,
		title: text,
		style: { background: fill },
		children: slips ? slips > 1 && slips : number,
	};
	if (readOnly) return <span role="img" {...square} />;
	return (
		<Link
			href={dayHref(d, today)}
			prefetch={false}
			aria-current={d === day ? "date" : undefined}
			{...square}
		/>
	);
}

type Planning = {
	/** How many plans there are for a day still to come. */
	planned: (day: Day) => number;
};

/** One day of the week, ringed in the colours of the areas that moved. Days to come open too. */
function DayRing({
	d,
	dates,
	today,
	start,
	day,
	mark,
	planned,
}: Shared & Planning & { d: Day }) {
	const number = <span>{dates.date(d)}</span>;
	if (d > today)
		return (
			<Link
				href={dayHref(d, today)}
				prefetch={false}
				aria-current={d === day ? "date" : undefined}
				aria-label={`${dates.longDay(d)}: ${planned(d) || "nothing"} planned`}
				className={cn("day-ring", d !== day && "text-muted-foreground!")}
			>
				{number}
			</Link>
		);
	if (d < start && d !== day) return <span className="day-ring">{number}</span>;
	const { label, colors } = mark(d);
	return (
		<Link
			href={dayHref(d, today)}
			prefetch={false}
			aria-current={d === day ? "date" : undefined}
			aria-label={`${dates.longDay(d)}: ${label}`}
			className="day-ring"
			style={{ background: colors ? ring(colors) : "var(--line)" }}
		>
			{number}
		</Link>
	);
}

/** The week being looked at, with a way to the days around it. */
function Week(props: Shared & Planning & { day: Day }) {
	const { day, today, start, mark, dates, planned } = props;
	const monday = periodStart(day, "week");
	const step = "mb-6 grid h-11 w-7 shrink-0 place-items-center rounded-lg";
	return (
		<nav aria-label="Days">
			<div className="mb-3 flex justify-center">
				<DayPicker
					day={day}
					today={today}
					start={start}
					mark={mark}
					// What's behind you is either done or on today's list.
					planned={(d) => (d > today ? planned(d) : 0)}
				/>
			</div>
			<div className="flex items-end gap-1">
				{day > FIRST_DAY ? (
					<Link
						href={dayHref(addDays(day, -1), today)}
						aria-label="Day before"
						className={step}
					>
						<ChevronLeftIcon className="size-5" />
					</Link>
				) : (
					<span className={step} />
				)}
				<ol className="grid flex-1 grid-cols-7 gap-1.5">
					{Array.from({ length: 7 }, (_, i) => {
						const d = addDays(monday, i);
						const counts = d <= today && (d >= start || d === day);
						return (
							<li key={d} className="text-center text-sm">
								<span
									aria-hidden="true"
									className={cn(
										"mb-1 block text-muted-foreground",
										d === today && "font-bold text-foreground",
									)}
								>
									{dates.weekday(d).slice(0, 1)}
								</span>
								<DayRing d={d} {...props} />
								<span
									aria-hidden="true"
									className="mt-1 block h-5 font-semibold"
								>
									{counts && signed(mark(d).score ?? 0)}
									{d > today && planned(d) > 0 && (
										<span className="mx-auto mt-1.5 block size-1.5 rounded-full bg-foreground" />
									)}
								</span>
							</li>
						);
					})}
				</ol>
				<Link
					href={dayHref(addDays(day, 1), today)}
					aria-label="Day after"
					className={step}
				>
					<ChevronRightIcon className="size-5" />
				</Link>
			</div>
		</nav>
	);
}

/** The day being looked at and how it's going, that opens its week. Today's starts out closed. */
export function DayAndWeek({
	children,
	...props
}: React.ComponentProps<typeof Week> & {
	/** What goes beside the day. */
	children?: React.ReactNode;
}) {
	const { day, today, dates, mark } = props;
	const { label, colors, score = 0 } = mark(day);
	const counts = day <= today;
	return (
		<Collapsible.Root defaultOpen={day !== today}>
			<div className="flex flex-wrap items-center justify-between gap-2.5 sm:justify-start">
				<Collapsible.Trigger
					className={buttonVariants({
						variant: "outline",
						size: "sm",
						className: cn("rounded-full", counts && "gap-2 pl-1"),
					})}
				>
					{counts && (
						<span
							aria-hidden="true"
							className="day-ring w-7! p-[3px]!"
							style={{ background: colors ? ring(colors) : "var(--line)" }}
						>
							<span className="text-foreground text-xs!">{signed(score)}</span>
						</span>
					)}
					{dates.longDay(day)}
					<span className="sr-only">{counts && `: ${label}`}, its week</span>
					<ChevronDownIcon className="transition-transform duration-300 group-data-panel-open/button:rotate-180 motion-reduce:transition-none" />
				</Collapsible.Trigger>
				{children}
			</div>
			<Collapsible.Panel className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-300 ease-in-out data-ending-style:h-0 data-starting-style:h-0 motion-reduce:transition-none">
				<div className="max-w-[25rem] pt-5">
					<Week {...props} />
				</div>
			</Collapsible.Panel>
		</Collapsible.Root>
	);
}

type Total = {
	/** Shown by the month's name. */
	total?: (from: Day, to: Day) => number;
};

function Month({
	from,
	to,
	total,
	...shared
}: Shared & Total & { from: Day; to: Day }) {
	const days: Day[] = [];
	for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
	const sum = total?.(from, to);
	return (
		<div className="month">
			<div className="mb-2 flex items-baseline justify-between">
				<h3 className="font-semibold! text-sm tracking-normal!">
					{shared.dates.monthTitle(from)}
				</h3>
				{!!sum && <span className="text-muted-foreground text-sm">{sum}</span>}
			</div>
			<div className="grid grid-cols-7 gap-[3px]">
				{days.map((d, i) => (
					<div
						key={d}
						style={
							i === 0
								? {
										gridColumnStart:
											new Date(`${d}T00:00:00Z`).getUTCDay() || 7,
									}
								: undefined
						}
					>
						<DaySquare d={d} {...shared} />
					</div>
				))}
			</div>
		</div>
	);
}

/** The whole year as squares to fill in, so it looks like a year from the first day. */
export function Year({ year, ...shared }: Shared & Total & { year: number }) {
	return (
		<div className="grid grid-cols-3 gap-x-5 gap-y-6 sm:grid-cols-4 sm:gap-x-7 md:grid-cols-6">
			{shared.dates.months(year).map((month) => (
				<Month key={month.from} {...month} {...shared} />
			))}
		</div>
	);
}
