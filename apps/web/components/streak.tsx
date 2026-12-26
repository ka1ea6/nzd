"use client";

import { BADGES, type Period } from "@nzd/db/rules";
import { FlameIcon } from "lucide-react";
import { useState } from "react";
import { Sheet } from "@/components/reveal";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";

const SHORT = { day: "d", week: "w", month: "mo", year: "y" };

/** A streak as a flame and a number. It's lit once this day, week, month or year is safe. */
export function Flame({
	run,
	period,
	safe,
	label = `${plural(run, period)} in a row`,
}: {
	run: number;
	period: Period;
	safe: boolean;
	/** What it's read out as. */
	label?: string;
}) {
	if (!run) return null;
	return (
		<span
			title={label}
			className={cn(
				"inline-flex shrink-0 items-center gap-1 text-sm leading-none tracking-normal",
				safe ? "font-semibold" : "font-normal text-(--soft)",
			)}
		>
			<FlameIcon
				aria-hidden="true"
				className={cn("size-4", safe && "fill-(--ember) text-(--ember)")}
			/>
			<span aria-hidden="true">
				{run}
				{SHORT[period]}
			</span>
			<span className="sr-only">, {label}</span>
		</span>
	);
}

/** The days without a zero. Opens the badges. */
export function StreakButton({
	run,
	longest,
	safe,
}: {
	run: number;
	longest: number;
	/** Something's been done today. */
	safe: boolean;
}) {
	const [open, setOpen] = useState(false);
	const next = BADGES.find((days) => days > run);
	const last = BADGES.findLast((days) => days <= run) ?? 0;
	const text = !run
		? longest
			? `Your longest was ${plural(longest, "day")}. One thing starts a new one.`
			: "One thing today starts it."
		: !safe
			? "Do one thing today to keep it."
			: !next
				? "You have every badge."
				: last === run
					? `New badge! The next one is at ${next} days.`
					: `${plural(next - run, "day")} to your next badge.`;
	return (
		<>
			<Button
				variant="outline"
				size="sm"
				aria-haspopup="dialog"
				aria-label={`${plural(run, "day")} without a zero. ${text}`}
				className="rounded-full"
				onClick={() => setOpen(true)}
			>
				<FlameIcon
					// Mounted again when it's lit, so it pops.
					key={`${safe}`}
					className={cn(
						"size-4.5",
						safe &&
							"zoom-in-50 animate-in fill-(--flame) text-(--flame) duration-300 motion-reduce:animate-none",
					)}
				/>
				{run}d
			</Button>
			<Sheet
				open={open}
				onOpenChange={setOpen}
				title={`${plural(run, "day")} without a zero`}
			>
				<p className="text-muted-foreground">{text}</p>
				<ul aria-label="Badges" className="mt-5 grid grid-cols-5 gap-3">
					{BADGES.map((days) => (
						<li
							key={days}
							className={cn(
								"grid aspect-square place-items-center rounded-full font-bold",
								days <= run
									? "bg-(--flame)"
									: days === next
										? "ring-2 ring-(--flame) ring-inset"
										: "bg-muted text-muted-foreground",
							)}
						>
							{days}
							<span className="sr-only">
								{" "}
								days{days <= run ? ", earned" : ""}
							</span>
						</li>
					))}
				</ul>
			</Sheet>
		</>
	);
}
