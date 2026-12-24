import type { Day, Period } from "@nzd/db/rules";

const format = (day: Day, options: Intl.DateTimeFormatOptions) =>
	new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" })
		.format(new Date(`${day}T00:00:00Z`))
		.replace(",", "");

/** "Thursday 24 December" */
export const longDay = (day: Day) =>
	format(day, { weekday: "long", day: "numeric", month: "long" });
/** "24 December" */
export const shortDay = (day: Day) =>
	format(day, { day: "numeric", month: "long" });
export const monthTitle = (day: Day) => format(day, { month: "long" });

export const weekday = (day: Day) => format(day, { weekday: "long" });

export const dayHref = (day: Day, today: Day) =>
	day === today ? "/app" : `/app/day/${day}`;

/** "+3", "−1", "0" */
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

/** "1 day", "3 weeks" */
export const plural = (n: number, unit: Period | "step" | "slip") =>
	`${n} ${unit}${n === 1 ? "" : "s"}`;
