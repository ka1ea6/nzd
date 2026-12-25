import { areaStreak, type Day } from "@nzd/db/rules";
import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { useDates } from "@/lib/dates";
import { describeDue, describePause, describeProgress } from "@/lib/describe";
import { plural } from "@/lib/format";
import type { Area, Tracked } from "@/lib/types";

/** How an area and its habits are going today. Each habit opens its own page. */
export function AreaDetails({
	area,
	data,
	today,
}: {
	area?: Area;
	data: Tracked;
	today: Day;
}) {
	const dates = useDates();
	const streak = area ? areaStreak(data, area.id, today) : 0;
	const habits = data.habits.filter(
		(h) => !h.archived && h.areaId === (area?.id ?? null),
	);
	return (
		<>
			{streak > 1 && <p>Something done {plural(streak, "week")} in a row</p>}
			{habits.length > 0 && (
				<ul className="my-4 border-t">
					{habits.map((habit) => (
						<li key={habit.id} className="border-b">
							<Link
								href={`/app/habit/${habit.id}`}
								className="flex items-center gap-3 py-2.5 no-underline"
							>
								<span className="min-w-0 flex-1">
									<span className="wrap-anywhere block font-semibold">
										{habit.name}
									</span>
									<span className="block text-muted-foreground text-sm">
										{[
											describePause(habit, today, dates) ??
												describeProgress(habit, today, true) ??
												"Every day",
											describeDue(habit, today, dates)?.text,
										]
											.filter(Boolean)
											.join(". ")}
									</span>
								</span>
								<ChevronRightIcon className="size-5 shrink-0" />
							</Link>
						</li>
					))}
				</ul>
			)}
		</>
	);
}
