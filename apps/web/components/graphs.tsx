import {
	addDays,
	type Day,
	periodStart,
	stepsByDay,
	sumSteps,
	weekdayOf,
} from "@nzd/db/rules";
import { TrendingDownIcon, TrendingUpIcon } from "lucide-react";
import { useState } from "react";
import { areaHex, tint } from "@/lib/colors";
import type { Dates, Graph, Range } from "@/lib/format";
import type { Area, Tracked } from "@/lib/types";
import { cn } from "@/lib/utils";

/** With a real minus sign. */
export const minus = (n: number) => `${n}`.replace("-", "−");
export const net = ({ forward, back }: ReturnType<typeof sumSteps>) =>
	forward - back;

/** What one bar covers, and what's written under it. */
type Slot = {
	from: Day;
	to: Day;
	name: string;
	tick?: string | number;
	/** Under the tick: the month or year, where it changes. */
	group?: string | number;
};

/** Leaves a group only where it changes, cut short if there's no room before the next one. */
function onChange(slots: Slot[], short: Dates["short"]) {
	const starts = slots.flatMap((s, i) => {
		const last = slots.slice(0, i).findLast((other) => other.group);
		return s.group && s.group !== last?.group ? [i] : [];
	});
	return slots.map((s, i) => {
		const at = starts.indexOf(i);
		if (at < 0) return { ...s, group: undefined };
		const room = ((starts[at + 1] ?? slots.length) - i) / slots.length;
		return typeof s.group === "string" && room < 0.25
			? { ...s, group: short(s.group) }
			: s;
	});
}

/** The days, weeks or months in a range, up to now. Months are the calendar's own. */
export function slotsOf(range: Range, today: Day, dates: Dates): Slot[] {
	const { date, longDay, monthTitle, short, shortDay } = dates;
	if (range === "week")
		return Array.from({ length: 7 }, (_, i) => {
			const day = addDays(today, i - 6);
			return {
				from: day,
				to: day,
				name: day === today ? "Today so far" : longDay(day),
				tick: short(dates.weekday(day)),
				group: date(day),
			};
		});
	if (range === "month")
		return onChange(
			Array.from({ length: 28 }, (_, i) => {
				const day = addDays(today, i - 27);
				return {
					from: day,
					to: day,
					name: day === today ? "Today so far" : longDay(day),
					// There's only room for the Mondays.
					...(weekdayOf(day) === 0 && {
						tick: date(day),
						group: monthTitle(day),
					}),
				};
			}),
			short,
		);
	if (range === "3 months")
		return onChange(
			Array.from({ length: 12 }, (_, i) => {
				const from = addDays(periodStart(today, "week"), 7 * (i - 11));
				return {
					from,
					to: addDays(from, 6),
					name: i === 11 ? "This week so far" : `Week of ${shortDay(from)}`,
					tick: date(from),
					group: monthTitle(from),
				};
			}),
			short,
		);
	const year = dates.year(today);
	const months = dates.months(year);
	return onChange(
		[...dates.months(year - 1), ...months]
			.filter((m) => m.from <= today)
			.slice(-months.length)
			.map((m) => ({
				...m,
				name: m.to >= today ? "This month so far" : monthTitle(m.from),
				tick: short(monthTitle(m.from)),
				group: dates.year(m.from),
			})),
		short,
	);
}

type Series = {
	name: string;
	hex: string;
	steps: ReturnType<typeof stepsByDay>;
};
type Bar = Slot & {
	/** Each series' steps forward, and what's left of them after the steps back. */
	forward: number[];
	net: number[];
	/** All of them together. */
	up: number;
	back: number;
	label: string;
};

const barsOf = (series: Series[], slots: Slot[]): Bar[] =>
	slots.map((slot) => {
		const sums = series.map((s) => sumSteps(s.steps, slot.from, slot.to));
		const up = sums.reduce((n, s) => n + s.forward, 0);
		const back = sums.reduce((n, s) => n + s.back, 0);
		return {
			...slot,
			forward: sums.map((s) => s.forward),
			net: sums.map(net),
			up,
			back,
			label: `${slot.name}: ${up} forward${back ? `, ${back} back` : ""}`,
		};
	});

/**
 * Steps over time, as bars or a line. Radio buttons underneath, so arrow keys go through them.
 * Bars: forward goes up, a piece for each series, and back goes down. Line: what's left of both.
 */
function Plot({
	id,
	bars,
	series,
	graph,
	height,
	picked,
	onPick,
}: {
	id: string;
	bars: Bar[];
	series: Series[];
	graph: Graph;
	/** Room for the marks, in pixels. */
	height: number;
	picked: number;
	onPick: (i: number) => void;
}) {
	const isLine = graph === "line";
	const last = bars.length - 1;
	const inset = last > 13 ? "inset-x-px" : "inset-x-[3px]";
	const totals = bars.map((b) => (isLine ? b.up - b.back : b.up));
	const every = isLine ? [...totals, ...bars.flatMap((b) => b.net)] : totals;
	const high = Math.max(0, ...every);
	const low = isLine
		? Math.min(0, ...every)
		: -Math.max(...bars.map((b) => b.back));
	const best = totals.indexOf(Math.max(...totals));
	const px = (n: number) => (n / (high - low || 1)) * height;
	// A little one still has to be seen.
	const tall = (n: number) => n && Math.max(4, Math.round(px(n)));
	/** Room for a number above the marks. */
	const TOP = 22;
	const y = (n: number) => TOP + px(high - n);

	/** Whether the line comes down to a point, so its number goes underneath if there's room. */
	const isDip = (i: number) => {
		const n = totals[i] ?? 0;
		const around = (totals[i - 1] ?? n) + (totals[i + 1] ?? n);
		return isLine && around > 2 * n && y(n) + 30 < TOP + height;
	};

	const line = (values: number[], hex: string, width: number) => {
		const at = values.map((n, i) => `${i + 0.5},${y(n)}`);
		const path = {
			fill: "none",
			stroke: hex,
			strokeWidth: width,
			strokeLinejoin: "round",
			strokeLinecap: "round",
			vectorEffect: "non-scaling-stroke",
		} as const;
		return (
			<>
				<polyline points={at.slice(0, -1).join(" ")} {...path} />
				{/* The last one isn't over, so it isn't a drop. */}
				<polyline points={at.slice(-2).join(" ")} {...path} opacity={0.45} />
			</>
		);
	};

	return (
		<div className="mt-4">
			<div className="relative">
				<div className="grid auto-cols-fr grid-flow-col">
					{bars.map((b, i) => (
						<label
							key={b.from}
							onPointerEnter={(event) =>
								event.pointerType === "mouse" && onPick(i)
							}
							className="relative rounded-md has-checked:bg-foreground/10 has-focus-visible:outline-2 has-focus-visible:outline-foreground"
							style={{ height: TOP + height + 8 }}
						>
							<input
								type="radio"
								name={`plot-${id}`}
								className="sr-only"
								aria-label={b.label}
								checked={picked === i}
								onChange={() => onPick(i)}
							/>
							{!isLine && (
								<span
									aria-hidden="true"
									className={cn(
										"absolute mx-auto flex max-w-6 flex-col-reverse overflow-hidden rounded-t-[4px]",
										inset,
										i === last && "opacity-55",
									)}
									style={{ bottom: 8 + height - px(high) }}
								>
									{series.map(
										(s, j) =>
											!!b.forward[j] && (
												<span
													key={s.name}
													className="block border-(--gap) not-last:border-t-2"
													style={{
														height: tall(b.forward[j]),
														background: s.hex,
													}}
												/>
											),
									)}
								</span>
							)}
							{!isLine && (
								<span
									aria-hidden="true"
									className={cn(
										"absolute mx-auto block max-w-6 rounded-b-[4px] bg-(--back)",
										inset,
									)}
									style={{ top: y(0), height: tall(b.back) }}
								/>
							)}
						</label>
					))}
				</div>
				<div
					aria-hidden="true"
					className="pointer-events-none absolute inset-0"
				>
					<span
						className="absolute inset-x-0 border-foreground/40 border-t"
						style={{ top: y(0) }}
					/>
					{isLine && (
						<svg
							className="absolute inset-0 size-full overflow-visible"
							viewBox={`0 0 ${bars.length} ${TOP + height + 8}`}
							preserveAspectRatio="none"
							aria-hidden="true"
						>
							{series.length > 1 &&
								series.map((s, j) => (
									<g key={s.name}>
										{line(
											bars.map((b) => b.net[j] ?? 0),
											s.hex,
											2,
										)}
									</g>
								))}
							{line(totals, "var(--foreground)", 3)}
						</svg>
					)}
					{totals.map(
						(n, i) =>
							(i === picked ||
								// In a narrow graph, two numbers side by side would touch.
								(i === best && (last < 14 || Math.abs(i - picked) > 2))) && (
								<span
									key={bars[i]?.from}
									className="absolute -translate-x-1/2 text-center font-semibold text-xs leading-5"
									style={{
										left: `${((i + 0.5) / bars.length) * 100}%`,
										top: isDip(i)
											? y(n) + 7
											: (isLine ? y(n) - 5 : y(0) - tall(n)) - 20,
									}}
								>
									{minus(n)}
									{isLine && (
										<span
											className={cn(
												"absolute left-1/2 size-2.5 -translate-x-1/2 rounded-full bg-foreground ring-(--gap) ring-2",
												isDip(i) ? "-top-3" : "top-full",
											)}
										/>
									)}
								</span>
							),
					)}
				</div>
			</div>
			{/* The dates. The radio buttons say them too. */}
			<div
				aria-hidden="true"
				className="mt-1 grid h-9 auto-cols-fr grid-flow-col text-(--soft) text-xs max-[359px]:text-[0.625rem]"
			>
				{bars.map(({ from, tick, group }, i) => (
					<span
						key={from}
						className={cn(
							"flex w-0 min-w-full flex-col items-center whitespace-nowrap",
							i === picked && "font-semibold text-foreground",
						)}
					>
						<span>{tick}</span>
						<span
							className={cn(
								// A month's name starts under its first bar and runs on.
								typeof group === "string" && "self-start",
							)}
						>
							{group}
						</span>
					</span>
				))}
			</div>
		</div>
	);
}

/** Every area in one graph, each in its colour. */
export function AllGraph({
	areas,
	data,
	slots,
	graph,
}: {
	areas: (Area | undefined)[];
	data: Tracked;
	slots: Slot[];
	graph: Graph;
}) {
	const [picked, setPicked] = useState(slots.length - 1);
	const series = areas.map((area) => ({
		name: area?.name ?? "Everything else",
		hex: areaHex(area),
		steps: stepsByDay(data, area?.id ?? null),
	}));
	const bars = barsOf(series, slots);
	const bar = bars[picked];
	const isLine = graph === "line";
	return (
		<fieldset
			className="tile ink mb-3 sm:p-6!"
			style={{ "--gap": "#171a2b", "--back": "#ff7a70" } as React.CSSProperties}
		>
			<legend className="sr-only">All areas over time</legend>
			<h3 className="text-xl">All areas</h3>
			<Plot
				id="all"
				bars={bars}
				series={series}
				graph={graph}
				height={150}
				picked={picked}
				onPick={setPicked}
			/>
			<p className="mt-3">{bar?.label}</p>
			<ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
				{[
					...(isLine && bar
						? [{ name: "All", hex: "#ffffff", n: bar.up - bar.back }]
						: []),
					...series.map(({ name, hex }, j) => ({
						name,
						hex,
						n: (isLine ? bar?.net : bar?.forward)?.[j] ?? 0,
					})),
				].map(({ name, hex, n }) => (
					<li key={name} className="flex min-w-0 items-center gap-2">
						<span
							aria-hidden="true"
							className="size-3 shrink-0 rounded-full"
							style={{ background: hex }}
						/>
						<span className="wrap-anywhere min-w-0">{name}</span>
						<b>{minus(n)}</b>
					</li>
				))}
			</ul>
		</fieldset>
	);
}

type AreaProps = {
	area?: Area;
	data: Tracked;
	slots: Slot[];
	/** Where the stretch to compare with starts. It ends where the slots begin. */
	before: Day;
	today: Day;
	graph: Graph;
};

/** What the plot in an area's block needs to know about its colour. */
export const plotTint = (area?: Area) =>
	({
		...tint(areaHex(area)),
		"--gap": areaHex(area),
		"--back": "#a80f28",
	}) as React.CSSProperties;

/** One area's steps, on a scale of its own, for a block in its colour. */
export function AreaPlot({
	area,
	data,
	slots,
	before,
	today,
	graph,
	when = "",
	more,
}: AreaProps & {
	/** After the number of steps: " in the last 12 weeks" */
	when?: string;
	/** What else to say after that. */
	more?: React.ReactNode;
}) {
	const [picked, setPicked] = useState(slots.length - 1);
	const name = area?.name ?? "Everything else";
	const steps = stepsByDay(data, area?.id ?? null);
	const series = [{ name, hex: "var(--foreground)", steps }];
	const bars = barsOf(series, slots);

	const from = slots[0]?.from ?? today;
	const lately = net(sumSteps(steps, from, today));
	const earlier = net(sumSteps(steps, before, addDays(from, -1)));
	const began = Object.keys(steps).sort()[0];
	const isOld = !!began && began <= before;
	const Trend = lately > earlier ? TrendingUpIcon : TrendingDownIcon;

	return (
		<>
			<p className="mt-1.5 flex items-center gap-1.5">
				{isOld && lately !== earlier && (
					<Trend className="size-5 shrink-0 stroke-[2.5]" />
				)}
				<span>
					<b>
						{minus(lately)} {lately === 1 ? "step" : "steps"}
					</b>
					{when}
					{isOld &&
						(lately === earlier
							? ", same as before that"
							: `, ${lately > earlier ? "up" : "down"} from ${minus(earlier)}`)}
					{more}
				</span>
			</p>
			{bars.some((b) => b.up || b.back) ? (
				<>
					<Plot
						id={area?.id ?? ""}
						bars={bars}
						series={series}
						graph={graph}
						height={96}
						picked={picked}
						onPick={setPicked}
					/>
					<p className="mt-2 text-sm">{bars[picked]?.label}</p>
				</>
			) : (
				<p className="mt-4">Nothing logged in this time.</p>
			)}
		</>
	);
}

/** An area's block on the progress page. */
export function AreaGraph(props: AreaProps) {
	const name = props.area?.name ?? "Everything else";
	return (
		<fieldset className="tile" style={plotTint(props.area)}>
			<legend className="sr-only">{name} over time</legend>
			<h3 className="wrap-anywhere text-xl">{name}</h3>
			<AreaPlot {...props} />
		</fieldset>
	);
}
