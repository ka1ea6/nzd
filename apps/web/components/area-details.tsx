"use client";

import {
	addDays,
	areaStreak,
	type Day,
	dayIn,
	daysBetween,
	doneByWeek,
	finishLine,
	habitRecord,
	periodStart,
	stepsByDay,
	sumSteps,
} from "@nzd/db/rules";
import { FlagIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AreaForm } from "@/components/area-form";
import { Back } from "@/components/back";
import { Goals, partOf } from "@/components/goals";
import { AreaPlot, plotTint, slotsOf } from "@/components/graphs";
import { HabitForm } from "@/components/habit-form";
import { HabitRecord } from "@/components/habit-record";
import { Details } from "@/components/habit-row";
import { notFrom, PlanCard, wasDoneOn } from "@/components/plan-card";
import { Plans } from "@/components/plans";
import { Sheet } from "@/components/reveal";
import { ShareForm } from "@/components/share";
import { Button } from "@/components/ui/button";
import { areaHex, tint } from "@/lib/colors";
import { useDates } from "@/lib/dates";
import {
	describeDue,
	describePause,
	describeProgress,
	isCounted,
} from "@/lib/describe";
import { dayAndYear, dayHref, duration, plural, timeIn } from "@/lib/format";
import type { Area, Goal, Habit, Plan, Tracked, Win } from "@/lib/types";
import { useLocalDay } from "@/lib/use-local-day";
import { useTracked } from "@/lib/use-track";

/** How long it all took, on the days they said. */
const timeSpent = (
	days: ReturnType<typeof doneByWeek<Habit, Win>>[number]["days"],
) =>
	days
		.flatMap(({ day, habits, wins }) => [
			...habits.map((h) => h.minutes[day] ?? 0),
			...wins.map((w) => w.minutes ?? 0),
		])
		.reduce((a, b) => a + b, 0);

/** How an area is going, what's ahead in it, and everything done so far. */
export function AreaDetails({
	id,
	created,
	today,
	timeZone,
}: {
	/** Null for what's outside any area. */
	id: string | null;
	/** The day each habit was added. */
	created: Record<string, Day>;
	today: Day;
	timeZone: string;
}) {
	useLocalDay(today);
	const dates = useDates();
	const router = useRouter();
	const data = useTracked();
	const [panel, setPanel] = useState<"edit" | "share" | "habit">("edit");
	const [open, setOpen] = useState(false);
	const show = (next: typeof panel) => {
		setPanel(next);
		setOpen(true);
	};
	const close = () => setOpen(false);

	const area = data.areas.find((a) => a.id === id);
	const isGone = id !== null && !area;
	useEffect(() => {
		if (isGone) router.replace("/app");
	}, [isGone, router]);
	if (isGone) return null;

	const name = area?.name ?? "Everything else";
	const streak = id ? areaStreak(data, id, today) : 0;
	const slots = slotsOf("3 months", today, dates);
	const from = slots[0]?.from ?? today;
	const habits = data.habits.filter((h) => !h.archived && h.areaId === id);
	const spent = timeSpent(
		doneByWeek(data, id)
			.flatMap((w) => w.days)
			.filter(({ day }) => day >= from),
	);

	return (
		<>
			<Back />
			<section
				aria-label="How it’s going"
				className="tile mt-5 sm:p-8!"
				style={plotTint(area)}
			>
				<h1 className="wrap-anywhere">{name}</h1>
				{area && (
					<h2 className="mt-6 text-3xl!">
						{streak > 0
							? `${plural(streak, "day")} in a row`
							: "No run right now"}
					</h2>
				)}
				<fieldset>
					<legend className="sr-only">Steps each week</legend>
					<AreaPlot
						area={area}
						data={data}
						slots={slots}
						// The same number of days just before, to compare with.
						before={addDays(from, -daysBetween(from, today) - 1)}
						today={today}
						graph="bars"
						when=" in the last 12 weeks"
						more={
							spent > 0 && (
								<>
									. <b className="whitespace-nowrap">{duration(spent)}</b> in
									all
								</>
							)
						}
					/>
				</fieldset>
				{area && (
					<div className="mt-6 flex gap-3">
						<Button variant="outline" onClick={() => show("edit")}>
							Edit
						</Button>
						<Button variant="outline" onClick={() => show("share")}>
							Share
						</Button>
					</div>
				)}
			</section>

			<div className="mt-10 grid items-start gap-x-12 gap-y-10 md:grid-cols-2">
				<Goals goals={data.goals} area={area} today={today} />
				<div className="min-w-0">
					<Plans
						plans={data.plans}
						areas={data.areas}
						today={today}
						areaId={id}
					/>
					<section className="mt-10" aria-labelledby="area-habits">
						<div className="mb-1 flex items-center justify-between gap-4">
							<h2 id="area-habits">Habits</h2>
							<Button variant="outline" size="sm" onClick={() => show("habit")}>
								Add a habit
							</Button>
						</div>
						{habits.length ? (
							<ul>
								{habits.map((habit) => (
									<HabitRecord
										key={habit.id}
										habit={habit}
										{...habitRecord(
											habit,
											created[habit.id] ?? today,
											today,
											from,
										)}
										hex={areaHex(area)}
										note={[
											describePause(habit, today, dates) ??
												describeProgress(habit, today, true) ??
												"Every day",
											describeDue(habit, today, dates)?.text,
										]
											.filter(Boolean)
											.join(". ")}
									/>
								))}
							</ul>
						) : (
							<p className="mt-3 text-muted-foreground">No habits yet.</p>
						)}
					</section>
				</div>
			</div>

			<Done
				data={data}
				goals={data.goals}
				plans={data.plans}
				area={area}
				today={today}
				timeZone={timeZone}
			/>

			<Sheet
				open={open}
				onOpenChange={setOpen}
				title={
					panel === "habit"
						? "Add a habit"
						: panel === "share"
							? `Share ${name}`
							: "Edit area"
				}
			>
				{panel === "habit" && (
					<HabitForm
						areaId={id}
						areas={data.areas}
						today={today}
						onDone={close}
					/>
				)}
				{panel === "share" && area && <ShareForm what={{ areaId: area.id }} />}
				{panel === "edit" && area && (
					<AreaForm area={area} areas={data.areas} onDone={close} />
				)}
			</Sheet>
		</>
	);
}

/** Weeks shown at first, and how many more each time. */
const FIRST = 2;
const MORE = 8;

/**
 * Everything done in an area, week by week. Plans and milestones stand out, then one-offs, each
 * with the time it was logged, then habits.
 */
function Done({
	data,
	goals,
	plans: all,
	area,
	today,
	timeZone,
}: {
	data: Omit<Tracked, "wins"> & { wins: Win[] };
	goals: Goal[];
	plans: Plan[];
	area?: Area;
	today: Day;
	timeZone: string;
}) {
	const dates = useDates();
	const [shown, setShown] = useState(FIRST);
	const areaId = area?.id ?? null;
	const weeks = doneByWeek(data, areaId);
	const steps = stepsByDay(data, areaId);
	const thisWeek = periodStart(today, "week");
	const weekName = (week: Day) =>
		week === thisWeek
			? "This week"
			: week === addDays(thisWeek, -7)
				? "Last week"
				: `Week of ${dayAndYear(week, today, dates)}`;
	/** What a one-off says about the milestone it's from, if it's from one. */
	const milestoneOf = (winId: string) => {
		const goal = goals.find((g) => g.milestones.some((m) => m.winId === winId));
		if (!goal) return null;
		return finishLine(goal)?.winId === winId ? "Finish line" : partOf(goal);
	};
	/** Something filled in for an earlier day has no time: when it was logged isn't when it was done. */
	const timeOf = ({ day, loggedAt }: Win) =>
		dayIn(timeZone, loggedAt) === day && (
			<span className="shrink-0 text-(--soft) text-sm leading-6">
				{timeIn(timeZone, loggedAt)}
			</span>
		);
	return (
		<section className="mt-12" aria-labelledby="done">
			<h2 id="done">Everything done</h2>
			{weeks.length === 0 && (
				<p className="mt-3 text-muted-foreground">
					Nothing yet. What you do here shows up week by week.
				</p>
			)}
			{weeks.slice(0, shown).map(({ week, days }) => (
				<section key={week} className="mt-6" aria-label={weekName(week)}>
					<div className="flex items-baseline justify-between gap-4 border-b pb-2">
						<h3 className="font-semibold text-base">{weekName(week)}</h3>
						<span className="text-muted-foreground text-sm">
							{plural(sumSteps(steps, week, addDays(week, 6)).forward, "step")}
							{timeSpent(days) > 0 && `, ${duration(timeSpent(days))}`}
						</span>
					</div>
					<ul>
						{days.map(({ day, habits, wins }) => {
							const plans = all.filter(
								(p) => p.areaId === areaId && wasDoneOn(p, data.wins, day),
							);
							return (
								<li key={day} className="flex gap-3 border-b py-2.5">
									<Link
										href={dayHref(day, today)}
										prefetch={false}
										aria-label={dates.longDay(day)}
										className="w-14 shrink-0 text-muted-foreground text-sm leading-6"
									>
										{dates.short(dates.weekday(day))} {dates.date(day)}
									</Link>
									<div className="grid min-w-0 flex-1 gap-1">
										{plans.map((plan) => {
											const win = wins.find((w) => w.id === plan.winId);
											return (
												<div
													key={plan.id}
													className="rounded-lg bg-(--c) px-3 py-1 [--soft:#353a55]"
													style={tint(areaHex(area))}
												>
													<PlanCard
														plan={plan}
														// What was done of it that day, if it was finished on another one.
														steps={
															win
																? plan.steps
																: plan.steps.filter((s) => s.doneOn === day)
														}
														day={day}
														today={today}
														control={win && timeOf(win)}
													/>
												</div>
											);
										})}
										{notFrom(wins, plans).map((win) => {
											const about = milestoneOf(win.id);
											if (!about)
												return (
													<div
														key={win.id}
														// Lines up with the times in the milestones' blocks.
														className="flex justify-between gap-3 pr-3"
													>
														<span className="wrap-anywhere min-w-0">
															<b className="font-semibold">{win.text}</b>
															{(win.note || win.minutes) && (
																<span className="block whitespace-pre-line text-(--soft) text-sm">
																	<Details
																		minutes={win.minutes}
																		note={win.note}
																	/>
																</span>
															)}
														</span>
														{timeOf(win)}
													</div>
												);
											return (
												<div
													key={win.id}
													className="flex gap-2.5 rounded-lg bg-(--c) px-3 py-2 [--soft:#353a55]"
													style={tint(areaHex(area))}
												>
													<FlagIcon className="mt-0.5 size-5 shrink-0" />
													<span className="min-w-0 flex-1">
														<b className="wrap-anywhere block font-semibold leading-snug">
															{win.text}
														</b>
														<span className="wrap-anywhere block text-(--soft) text-sm">
															{about}
														</span>
													</span>
													{timeOf(win)}
												</div>
											);
										})}
										{habits.length > 0 && (
											<span className="wrap-anywhere text-muted-foreground">
												{habits
													.map((h) => {
														const took = h.minutes[day];
														return isCounted(h)
															? `${h.name} ${h.entries[day]} of ${h.target}${took ? ` in ${duration(took)}` : ""}`
															: `${h.name}${took ? ` ${duration(took)}` : ""}`;
													})
													.join(", ")}
											</span>
										)}
									</div>
								</li>
							);
						})}
					</ul>
				</section>
			))}
			{weeks.length > shown && (
				<Button
					variant="outline"
					size="sm"
					className="mt-5"
					onClick={() => setShown(shown + MORE)}
				>
					Show earlier weeks
				</Button>
			)}
		</section>
	);
}
