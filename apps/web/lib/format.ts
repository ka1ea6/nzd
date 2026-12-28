import {
	addDays,
	type Day,
	ethiopianMonth,
	FIRST_DAY,
	MAX_MINUTES,
	type Period,
	periodEnd,
	toEthiopian,
	weekdayOf,
} from "@nzd/db/rules";

const format = (day: Day, options: Intl.DateTimeFormatOptions) =>
	new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" })
		.format(new Date(`${day}T00:00:00Z`))
		.replace(",", "");

/** Monday first. */
const DAYS = ["ሰኞ", "ማክሰኞ", "ረቡዕ", "ሐሙስ", "ዓርብ", "ቅዳሜ", "እሑድ"];
const MONTHS = [
	"መስከረም",
	"ጥቅምት",
	"ኅዳር",
	"ታኅሣሥ",
	"ጥር",
	"የካቲት",
	"መጋቢት",
	"ሚያዝያ",
	"ግንቦት",
	"ሰኔ",
	"ሐምሌ",
	"ነሐሴ",
	"ጳጉሜን",
];
const dayName = (day: Day) => DAYS[weekdayOf(day)] ?? "";
const month = (day: Day) => MONTHS[toEthiopian(day).month - 1] ?? "";
const monthDay = (day: Day) => `${month(day)} ${toEthiopian(day).date}`;

/** How a calendar writes days and divides a year. The Ethiopian one is in Amharic. Only what's shown: days are stored one way. */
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
	/** "3 May to 2 June", from two dates in words. Without an end it's still going. */
	range: (from: string, to?: string) => string;
	/** A weekday's or month's name, cut to fit under a bar. */
	short: (name: string) => string;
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
		range: (from, to = "now") => `${from} to ${to}`,
		short: (name) => name.slice(0, 3),
	},
	ethiopian: {
		weekday: dayName,
		longDay: (day) => `${dayName(day)} ${monthDay(day)}`,
		shortDay: monthDay,
		monthTitle: month,
		date: (day) => toEthiopian(day).date,
		year: (day) => toEthiopian(day).year,
		months: (year) =>
			MONTHS.map((_, i) => ({
				from: ethiopianMonth(year, i + 1),
				to: addDays(ethiopianMonth(year, i + 2), -1),
			})),
		yearStart: (year) => ethiopianMonth(year, 1),
		range: (from, to = "አሁን") => `ከ${from} እስከ ${to}`,
		short: (name) => name.slice(0, 2),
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

/** How far back the progress page can look. */
export const RANGES = ["week", "month", "3 months", "year"] as const;
export type Range = (typeof RANGES)[number];
/** How the progress graphs can look. */
export const GRAPHS = ["bars", "line"] as const;
export type Graph = (typeof GRAPHS)[number];

/** "24 December", with the year if it isn't this one. */
export const dayAndYear = (day: Day, today: Day, dates: Dates) =>
	dates.year(day) === dates.year(today)
		? dates.shortDay(day)
		: `${dates.shortDay(day)} ${dates.year(day)}`;

/** "14:05". Takes the timezone, so the server and the browser write the same. */
export const timeIn = (timeZone: string, at: Date) =>
	new Intl.DateTimeFormat("en-GB", { timeZone, timeStyle: "short" }).format(at);

/** "45m", "1h 20m", "2h" */
export const duration = (minutes: number) =>
	[
		minutes >= 60 && `${Math.floor(minutes / 60)}h`,
		minutes % 60 && `${minutes % 60}m`,
	]
		.filter(Boolean)
		.join(" ");

/** What someone typed as a length of time: "45", "1h 20m", "1.5h". Null if it makes no sense. */
export function toMinutes(text: string) {
	const [, hours, minutes] =
		text
			.toLowerCase()
			.match(
				/^\s*(?:(\d+(?:[.,]\d+)?)\s*h[a-z]*)?\s*(?:(\d+)\s*(?:m[a-z]*)?)?\s*$/,
			) ?? [];
	if (!hours && !minutes) return text.trim() ? null : 0;
	const total =
		Math.round(Number(hours?.replace(",", ".") ?? 0) * 60) +
		Number(minutes ?? 0);
	return total <= MAX_MINUTES ? total : null;
}

/** An area's own page. Null is what's outside any area. */
export const areaHref = (areaId: string | null) =>
	`/app/area/${areaId ?? "none"}`;

export const dayHref = (day: Day, today: Day) =>
	day === today ? "/app" : `/app/day/${day}`;

/** "+3", "−1", "0" */
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

/** "1 day", "3 weeks" */
export const plural = (
	n: number,
	unit: Period | "step" | "slip" | "milestone",
) => `${n} ${unit}${n === 1 ? "" : "s"}`;

/** Lists of what others do: long enough not to load twice as the page opens, and no longer. */
export const LIST_STALE = 5_000;
