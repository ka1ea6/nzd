import type { Day } from "@nzd/db/rules";
import Link from "next/link";
import { areaHex } from "@/lib/colors";
import type { Dates } from "@/lib/format";
import type { Tracked } from "@/lib/types";

/** One-offs shown before the rest are folded away. */
const RECENT = 12;

/** One-offs as cards. Each opens its day, unless they're someone else's. */
export function OneOffs({
	title,
	dates,
	wins,
	areas,
	href,
}: {
	title: string;
	dates: Dates;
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
							{dates.shortDay(win.day)}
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
