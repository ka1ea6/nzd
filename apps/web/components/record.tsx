import { type Day, dayStreaks, type Entries } from "@nzd/db/rules";
import Link from "next/link";
import { type Mark, Year } from "@/components/calendar";
import { areaHex } from "@/lib/colors";
import { dayHref, plural, shortDay } from "@/lib/format";
import type { Tracked } from "@/lib/types";

/** One-offs shown before the rest are folded away. */
const RECENT = 12;

/** The run without a zero, the year in your areas' colours, and everything written down in it. */
export function YearRecord({
	data,
	done,
	calendar,
}: {
	data: Tracked;
	done: Entries;
	calendar: { today: Day; start: Day; day: Day; mark: (day: Day) => Mark };
}) {
	const { today, start, day } = calendar;
	const days = new Set(Object.keys(done));
	const { current, longest } = dayStreaks(days, today);
	const year = Number(day.slice(0, 4));
	const wins = data.wins.filter((w) => w.day.startsWith(`${year}-`));
	const href = (d: Day) => dayHref(d, today);
	const nextYear = `${year + 1}-12-31`;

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
			<section
				aria-label="Your record"
				className="tile ink mt-3 p-5! sm:p-8! md:mt-4"
			>
				<div className="mb-8 flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
					<div>
						<h2 className="text-3xl!">
							{current > 0
								? `${plural(current, "day")} without a zero`
								: "Your next run starts today"}
						</h2>
						<p className="mt-2 text-muted-foreground">{summary.join(" ")}</p>
					</div>
					<div className="flex items-baseline gap-4">
						{start < `${year}-01-01` && (
							<Link href={href(`${year - 1}-12-31`)}>See {year - 1}</Link>
						)}
						<h3 className="text-xl">{year}</h3>
						{today > `${year}-12-31` && (
							<Link href={href(nextYear < today ? nextYear : today)}>
								See {year + 1}
							</Link>
						)}
					</div>
				</div>
				<Year year={year} {...calendar} />
			</section>

			<OneOffs
				title={`What you wrote down in ${year}`}
				wins={wins}
				areas={data.areas}
				href={href}
			/>
		</>
	);
}

/** One-offs as cards. Each opens its day, unless they're someone else's. */
export function OneOffs({
	title,
	wins,
	areas,
	href,
}: {
	title: string;
	wins: Tracked["wins"];
	areas: Tracked["areas"];
	href?: (day: Day) => string;
}) {
	const card =
		"block h-full rounded-[0.875rem] px-3.5 py-3 leading-tight no-underline";
	const list = (some: typeof wins) => (
		<ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-2 sm:gap-3">
			{some.map((win) => {
				const area = areas.find((a) => a.id === win.areaId);
				const style = { background: areaHex(area) };
				const text = (
					<>
						<span className="wrap-anywhere block font-semibold">
							{win.text}
						</span>
						<span className="mt-1 block text-[#353a55] text-sm">
							{shortDay(win.day)}
							{area && href && `, ${area.name}`}
						</span>
					</>
				);
				return (
					<li key={win.id}>
						{href ? (
							<Link
								href={href(win.day)}
								prefetch={false}
								className={card}
								style={style}
							>
								{text}
							</Link>
						) : (
							<div className={card} style={style}>
								{text}
							</div>
						)}
					</li>
				);
			})}
		</ul>
	);
	if (!wins.length) return null;
	return (
		<section className="mt-12" aria-label="One-offs">
			<h2 className="mb-4">{title}</h2>
			{list(wins.slice(0, RECENT))}
			{wins.length > RECENT && (
				<details className="mt-4">
					<summary className="mb-4 w-fit cursor-pointer rounded-lg font-semibold">
						{wins.length - RECENT} more
					</summary>
					{list(wins.slice(RECENT))}
				</details>
			)}
		</section>
	);
}
