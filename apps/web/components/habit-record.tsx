import Link from "next/link";
import { plural } from "@/lib/format";
import type { Habit } from "@/lib/types";

/** How often a habit hit its target, as a bar in its area's colour. Opens the habit. */
export function HabitRecord({
	habit,
	hits,
	total,
	hex,
	note,
}: {
	habit: Habit;
	hits: number;
	total: number;
	hex: string;
	note?: string | null;
}) {
	return (
		<li className="border-b">
			<Link
				href={`/app/habit/${habit.id}`}
				className="block py-3.5 no-underline"
			>
				<span className="flex items-baseline justify-between gap-4">
					<span className="wrap-anywhere font-semibold">{habit.name}</span>
					<span className="shrink-0">
						{total
							? `${hits} of ${plural(total, habit.period)}`
							: "Too early to say"}
					</span>
				</span>
				<span
					aria-hidden="true"
					className="mt-2 block h-2.5 overflow-hidden rounded-full bg-muted"
				>
					<span
						className="block h-full rounded-full"
						style={{
							width: `${total ? (hits / total) * 100 : 0}%`,
							background: hex,
						}}
					/>
				</span>
				{note && (
					<span className="mt-2 block text-muted-foreground text-sm">
						{note}
					</span>
				)}
			</Link>
		</li>
	);
}
