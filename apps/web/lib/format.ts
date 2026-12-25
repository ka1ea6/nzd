import { type Day, FIRST_DAY, type Period, periodEnd } from "@nzd/db/rules";

const format = (day: Day, options: Intl.DateTimeFormatOptions) =>
	new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" })
		.format(new Date(`${day}T00:00:00Z`))
		.replace(",", "");

/** How a calendar writes days and divides a year. Only what's shown: days are stored one way. */
export type Dates = {
	weekday: (day: Day) => string;
	/** "Thursday 24 December" */
	longDay: (day: Day) => string;
	/** "24 December" */
	shortDay: (day: Day) => string;
	monthTitle: (day: Day) => string;
	/** The day of the month. */
	date: (day: Day) => number;
	year: (day: Day) => number;
	/** The first and last day of each month. */
	months: (year: number) => { from: Day; to: Day }[];
	yearStart: (year: number) => Day;
};

export const CALENDARS = {
	gregorian: {
		weekday: (day) => format(day, { weekday: "long" }),
		longDay: (day) =>
			format(day, { weekday: "long", day: "numeric", month: "long" }),
		shortDay: (day) => format(day, { day: "numeric", month: "long" }),
		monthTitle: (day) => format(day, { month: "long" }),
		date: (day) => Number(day.slice(8)),
		year: (day) => Number(day.slice(0, 4)),
		months: (year) =>
			Array.from({ length: 12 }, (_, i) => {
				const from = `${year}-${String(i + 1).padStart(2, "0")}-01`;
				return { from, to: periodEnd(from, "month") };
			}),
		yearStart: (year) => `${year}-01-01`,
	},
} satisfies Record<string, Dates>;
export type Calendar = keyof typeof CALENDARS;

/** The year asked for in a link, or this one if that makes no sense. */
export function pickYear(asked: string | undefined, today: Day, dates: Dates) {
	const year = Number(asked);
	return Number.isInteger(year) &&
		year >= dates.year(FIRST_DAY) &&
		year < dates.year(today)
		? year
		: dates.year(today);
}

export const isCalendar = (name?: string): name is Calendar =>
	!!name && Object.hasOwn(CALENDARS, name);

export const dayHref = (day: Day, today: Day) =>
	day === today ? "/app" : `/app/day/${day}`;

/** "+3", "−1", "0" */
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

/** "1 day", "3 weeks" */
export const plural = (n: number, unit: Period | "step" | "slip") =>
	`${n} ${unit}${n === 1 ? "" : "s"}`;
