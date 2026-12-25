"use client";

import { type Day, dayStreaks, doneByDay } from "@nzd/db/rules";
import { useSuspenseQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Year } from "@/components/calendar";
import { OneOffs } from "@/components/one-offs";
import { useDates } from "@/lib/dates";
import { dayCalendar } from "@/lib/describe";
import { dayHref, plural } from "@/lib/format";
import { useTRPC } from "@/lib/trpc/client";
import { useLocalDay } from "@/lib/use-local-day";

/** The run without a zero, the year in your areas' colours, and everything written down in it. */
export function YearRecord({
	today,
	joined,
	year,
}: {
	today: Day;
	joined: Day;
	year: number;
}) {
	useLocalDay(today);
	const trpc = useTRPC();
	const { data } = useSuspenseQuery(trpc.tracked.queryOptions());
	const dates = useDates();
	const done = doneByDay(data);
	const calendar = dayCalendar(data, joined, today);
	const days = new Set(Object.keys(done));
	const { current, longest } = dayStreaks(days, today);

	const summary = [
		longest > current && `Your longest run is ${plural(longest, "day")}.`,
		days.size > current && `${plural(days.size, "day")} filled in so far.`,
		current > 0 && longest === current && "Your longest run yet.",
		current > 0 && !done[today] && "Today isn’t safe yet.",
		!days.size &&
			"Do one thing and today’s square fills with its area’s colour.",
	].filter(Boolean);

	return (
		<>
			<Link href="/app" className="mt-4 inline-block sm:mt-6">
				Back to today
			</Link>
			<section aria-label="Your record" className="tile ink mt-5 p-5! sm:p-8!">
				<div className="mb-8 flex flex-wrap items-start justify-between gap-x-8 gap-y-5">
					<div>
						<h1>
							{current > 0
								? `${plural(current, "day")} without a zero`
								: "Your next run starts today"}
						</h1>
						<p className="mt-3 text-muted-foreground">{summary.join(" ")}</p>
					</div>
					<div className="flex items-baseline gap-4">
						{calendar.start < dates.yearStart(year) && (
							<Link href={`?year=${year - 1}`}>See {year - 1}</Link>
						)}
						<h2 className="text-xl">{year}</h2>
						{year < dates.year(today) && (
							<Link href={`?year=${year + 1}`}>See {year + 1}</Link>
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
