"use client";

import { Popover } from "@base-ui/react/popover";
import { addDays, type Day, FIRST_DAY, periodStart } from "@nzd/db/rules";
import {
	CalendarDaysIcon,
	ChevronLeftIcon,
	ChevronRightIcon,
	ChevronsLeftIcon,
	ChevronsRightIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Mark } from "@/components/calendar";
import { Pills } from "@/components/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ring } from "@/lib/colors";
import { useCalendar, useDates } from "@/lib/dates";
import {
	CALENDARS,
	type Calendar,
	type Dates,
	dayHref,
	signed,
} from "@/lib/format";
import { cn } from "@/lib/utils";

function clamp(day: Day, min: Day, max: Day) {
	if (day < min) return min;
	return day > max ? max : day;
}

/** The month `day` is in, or one some months away. */
function monthAt(day: Day, dates: Dates, away = 0) {
	const year = dates.year(day);
	const months = [year - 1, year, year + 1].flatMap(dates.months);
	const now = months.findIndex((m) => m.from <= day && day <= m.to);
	return months[now + away] ?? { from: day, to: day };
}

/** The same date some months away, or that month's last day if it's shorter. */
function moveMonths(day: Day, dates: Dates, away: number) {
	const { from, to } = monthAt(day, dates, away);
	const moved = addDays(from, dates.date(day) - 1);
	return clamp(moved, from, to);
}

/** Where a key takes you from a day. */
function moveDay(day: Day, key: string, shift: boolean, dates: Dates) {
	const month = shift ? dates.months(dates.year(day)).length : 1;
	const to: Record<string, () => Day> = {
		ArrowLeft: () => addDays(day, -1),
		ArrowRight: () => addDays(day, 1),
		ArrowUp: () => addDays(day, -7),
		ArrowDown: () => addDays(day, 7),
		Home: () => periodStart(day, "week"),
		End: () => addDays(periodStart(day, "week"), 6),
		PageUp: () => moveMonths(day, dates, -month),
		PageDown: () => moveMonths(day, dates, month),
	};
	return to[key]?.();
}

/** What's shown on the days, for a calendar that's more than a way to pick one. */
type Marks = {
	/** How a day went: a ring in the colours of its areas, over its counter. */
	mark?: (day: Day) => Mark;
	/** Days before this have nothing to show. */
	start?: Day;
	/** How many plans there are for a day. The ones with some get a dot. */
	planned?: (day: Day) => number;
};

type Props = {
	/** Empty for no date, if that's allowed. */
	value: Day | "";
	onChange: (day: Day | "") => void;
	today: Day;
	min?: Day;
	max?: Day;
	/** What it says when it's empty. A date can be taken away again if there is one. */
	empty?: string;
} & Marks;

/** A date in words, that opens a month to pick from. Either calendar will do. */
export function DateField({ label, ...props }: Props & { label: string }) {
	const { value, today, empty = "Pick a day" } = props;
	const dates = useDates();
	const text = value
		? `${dates.longDay(value)}${dates.year(value) === dates.year(today) ? "" : ` ${dates.year(value)}`}`
		: empty;
	return (
		<div className="grid gap-1.5">
			<span aria-hidden="true">{label}</span>
			<MonthPopover
				label={label}
				{...props}
				trigger={
					<Popover.Trigger
						aria-label={`${label}: ${text}`}
						className="flex h-11 w-full min-w-0 items-center gap-2.5 rounded-lg bg-(--control) px-3 text-left"
					>
						<CalendarDaysIcon className="size-5 shrink-0" />
						<span className={cn("truncate", !value && "text-muted-foreground")}>
							{text}
						</span>
					</Popover.Trigger>
				}
			/>
		</div>
	);
}

/** For a time as well as a day. Empty for no time. */
type Time = { time: string; onTime: (time: string) => void };

/** A date and a time on something in a list: only an icon until there is one. */
export function DateButton({
	label,
	...props
}: Props & Time & { label: string }) {
	const dates = useDates();
	const { value, time } = props;
	return (
		<MonthPopover
			label={label}
			{...props}
			trigger={
				<Popover.Trigger
					aria-label={`${label}: ${value ? dates.longDay(value) : props.empty}${time && `, ${time}`}`}
					className="flex h-11 min-w-11 shrink-0 flex-col items-center justify-center rounded-lg bg-(--control) px-2.5 font-semibold text-sm"
				>
					{value ? (
						<>
							<span className="leading-tight">{dates.shortDay(value)}</span>
							{time && (
								<span className="font-normal leading-tight">{time}</span>
							)}
						</>
					) : (
						<CalendarDaysIcon className="size-5 text-muted-foreground" />
					)}
				</Popover.Trigger>
			}
		/>
	);
}

/** The month a day is in, that opens a calendar to go to any other day. */
export function DayPicker({
	day,
	today,
	...marks
}: { day: Day; today: Day } & Required<Marks>) {
	const router = useRouter();
	const dates = useDates();
	const month = `${dates.monthTitle(day)} ${dates.year(day)}`;
	return (
		<MonthPopover
			label="Go to a day"
			value={day}
			onChange={(to) => to && router.push(dayHref(to, today))}
			today={today}
			max="2099-12-31"
			{...marks}
			trigger={
				<Popover.Trigger
					render={<Button variant="outline" size="sm" />}
					aria-label={`${month}, open the calendar`}
				>
					<CalendarDaysIcon className="size-4.5" />
					{month}
				</Popover.Trigger>
			}
		/>
	);
}

function MonthPopover({
	label,
	trigger,
	...props
}: Props & Partial<Time> & { label: string; trigger: React.ReactNode }) {
	const saved = useCalendar();
	const [open, setOpen] = useState(false);
	const days = useRef<HTMLTableElement>(null);
	return (
		<Popover.Root open={open} onOpenChange={setOpen}>
			{trigger}
			<Popover.Portal>
				<Popover.Positioner
					align="start"
					sideOffset={8}
					collisionPadding={12}
					className="z-[60]"
				>
					<Popover.Popup
						aria-label={label}
						initialFocus={() =>
							days.current?.querySelector<HTMLElement>("[tabindex='0']") ?? true
						}
						className="max-h-(--available-height) w-84 max-w-[calc(100vw-1.5rem)] origin-(--transform-origin) scroll-pt-14 overflow-y-auto rounded-2xl bg-popover p-4 text-popover-foreground shadow-[0_12px_40px_rgb(23_26_43/0.22)] outline-none transition duration-150 data-ending-style:scale-97 data-starting-style:scale-97 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none"
					>
						<Month
							{...props}
							saved={saved}
							grid={days}
							onDone={() => setOpen(false)}
						/>
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}

/** One day can be tabbed to, and the arrow keys move from it. */
function Month({
	value,
	onChange,
	today,
	min = FIRST_DAY,
	max = "2100-01-01",
	empty,
	planned,
	mark,
	start: began = min,
	saved,
	grid,
	onDone,
	time,
	onTime,
}: Props &
	Partial<Time> & {
		saved: Calendar;
		grid: React.RefObject<HTMLTableElement | null>;
		onDone: () => void;
	}) {
	const [calendar, setCalendar] = useState(saved);
	const dates = CALENDARS[calendar];
	const within = (day: Day) => clamp(day, min, max);
	const [active, setActive] = useState(within(value || today));
	const byKey = useRef(false);
	useEffect(() => {
		if (!byKey.current) return;
		byKey.current = false;
		grid.current?.querySelector<HTMLElement>(`[data-day='${active}']`)?.focus();
	}, [active, grid]);

	const { from, to } = monthAt(active, dates);
	const year = dates.months(dates.year(active)).length;
	const monday = periodStart(from, "week");
	const weeks: Day[] = [];
	for (let d = monday; d <= to; d = addDays(d, 7)) weeks.push(d);
	const week = Array.from({ length: 7 }, (_, i) => i);
	const pick = (day: Day | "") => {
		onChange(day);
		// There may be a time to add.
		if (!onTime || !day) onDone();
	};
	const jump = (
		label: string,
		months: number,
		Icon: typeof ChevronLeftIcon,
	) => (
		<button
			type="button"
			aria-label={label}
			disabled={months < 0 ? from <= min : to >= max}
			onClick={() => setActive(within(moveMonths(active, dates, months)))}
			className="grid size-10 place-items-center rounded-full hover:bg-muted disabled:opacity-25"
		>
			<Icon className="size-5" />
		</button>
	);
	// Going back years a month at a time is slow.
	const isLong = min < addDays(max, -800);

	return (
		<>
			<fieldset>
				<legend className="sr-only">Calendar</legend>
				<Pills
					name="picker-calendar"
					value={calendar}
					onChange={setCalendar}
					options={Object.keys(CALENDARS) as Calendar[]}
				/>
			</fieldset>
			{/* On a short screen the days scroll, and it opens at the picked one. */}
			<div className="sticky top-0 z-10 mt-3 mb-1 flex items-center bg-popover">
				{isLong && jump("Year before", -year, ChevronsLeftIcon)}
				{jump("Month before", -1, ChevronLeftIcon)}
				<p
					id="picker-month"
					aria-live="polite"
					className="flex-1 text-center font-bold"
				>
					{dates.monthTitle(from)} {dates.year(from)}
				</p>
				{jump("Month after", 1, ChevronRightIcon)}
				{isLong && jump("Year after", year, ChevronsRightIcon)}
			</div>
			<table
				ref={grid}
				// biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: a table is what a grid of days is.
				role="grid"
				aria-labelledby="picker-month"
				className="w-full table-fixed text-center"
			>
				<thead>
					<tr>
						{week.map((i) => {
							const name = dates.weekday(addDays(monday, i));
							return (
								<th
									key={i}
									scope="col"
									aria-label={name}
									className="h-8 font-normal text-muted-foreground text-xs"
								>
									{dates.short(name)}
								</th>
							);
						})}
					</tr>
				</thead>
				<tbody>
					{weeks.map((start) => (
						<tr key={start}>
							{week.map((i) => {
								const day = addDays(start, i);
								if (day < from || day > to) return <td key={day} />;
								const plans = planned?.(day) ?? 0;
								const went =
									day <= today && day >= began ? mark?.(day) : undefined;
								return (
									<td key={day} className="p-0.5">
										<button
											type="button"
											data-day={day}
											tabIndex={day === active ? 0 : -1}
											aria-label={`${dates.longDay(day)} ${dates.year(day)}${went ? `: ${went.label}` : ""}${plans ? `, ${plans} planned` : ""}`}
											aria-pressed={day === value}
											aria-current={day === today ? "date" : undefined}
											disabled={day < min || day > max}
											onClick={() => pick(day)}
											onKeyDown={(event) => {
												const next = moveDay(
													day,
													event.key,
													event.shiftKey,
													dates,
												);
												if (!next) return;
												event.preventDefault();
												byKey.current = true;
												setActive(within(next));
											}}
											className={cn(
												"group mx-auto grid aspect-square w-full max-w-10 rounded-full focus-visible:outline-2 disabled:opacity-30",
												went && "p-1",
											)}
											style={{
												background:
													went &&
													(went.colors ? ring(went.colors) : "var(--line)"),
											}}
										>
											<span
												className={cn(
													"grid place-items-center rounded-full transition-colors",
													day === value
														? "bg-foreground font-bold text-white"
														: "group-enabled:group-hover:bg-muted",
													day !== value && went && "bg-popover",
													day === today &&
														day !== value &&
														"bg-muted font-bold",
												)}
											>
												{dates.date(day)}
											</span>
										</button>
										{mark && (
											<span
												aria-hidden="true"
												className="grid h-4 place-items-center font-semibold text-xs"
											>
												{went && signed(went.score ?? 0)}
												{plans > 0 && (
													<span className="size-1.5 rounded-full bg-foreground" />
												)}
											</span>
										)}
									</td>
								);
							})}
						</tr>
					))}
				</tbody>
			</table>
			{onTime && (
				<div className="mt-3 flex items-center gap-2">
					<label htmlFor="picker-time" className="shrink-0">
						Time
					</label>
					<Input
						id="picker-time"
						type="time"
						value={time}
						// It needs a day first.
						disabled={!value}
						onChange={(event) => onTime(event.target.value)}
						className="min-w-0 flex-1"
					/>
					<Button onClick={onDone}>Done</Button>
				</div>
			)}
			{empty && value && (
				<Button
					variant="outline"
					className="mt-3 w-full"
					onClick={() => pick("")}
				>
					{empty}
				</Button>
			)}
		</>
	);
}
