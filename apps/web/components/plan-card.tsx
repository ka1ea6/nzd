import {
	type Day,
	daysBetween,
	isStepDone,
	nextUp,
	planDay,
} from "@nzd/db/rules";
import { CheckIcon, ListChecksIcon } from "lucide-react";
import { toast } from "sonner";
import { Circle } from "@/components/habit-row";
import { newId } from "@/lib/changes";
import { useDates } from "@/lib/dates";
import { capital } from "@/lib/describe";
import { type Dates, plural } from "@/lib/format";
import type { Area, Plan, Tracked } from "@/lib/types";
import { useTrack } from "@/lib/use-track";
import { cn } from "@/lib/utils";

type Step = Plan["steps"][number];

/** Null for today. */
export const describeDay = (due: Day, today: Day, dates: Dates) => {
	const away = daysBetween(today, due);
	if (away > 0) return away === 1 ? "tomorrow" : dates.longDay(due);
	if (away === 0) return null;
	return away === -1 ? "from yesterday" : `from ${plural(-away, "day")} ago`;
};

/**
 * One that's up today, or has a step that is. One with a step done today stays for the rest of the
 * day, rather than leaving mid-list.
 */
export const isForNow = (plan: Plan, today: Day) =>
	!plan.winId &&
	(nextUp(plan, today) <= today ||
		(!plan.repeat && plan.steps.some((s) => s.doneOn === today)));

/** It was finished on this day, or a step of it was done. */
export const wasDoneOn = (plan: Plan, wins: Tracked["wins"], day: Day) =>
	plan.steps.some((s) => s.doneOn === day) ||
	wins.some((w) => w.id === plan.winId && w.day === day);

/** The one-offs that aren't from any of these plans. */
export const notFrom = <T extends { id: string }>(wins: T[], plans: Plan[]) => {
	const from = plans.flatMap((p) => [p.winId, ...p.steps.map((s) => s.winId)]);
	return wins.filter((w) => !from.includes(w.id));
};

/** Its day has come, or there's nothing left to do for it. */
export const canFinish = (plan: Plan, today: Day) =>
	planDay(plan, today) <= today ||
	(!plan.repeat && plan.steps.length > 0 && plan.steps.every((s) => s.doneOn));

/** Ticking a plan and its steps, each with a way back. */
export function usePlanTicks(areas: Area[]) {
	const { finishPlan, tickStep, updatePlan, removePlan, removeWin } =
		useTrack();
	/** Its folder may be closed, so say where it went. */
	const added = (plan: Plan, undo: () => void) =>
		toast(
			`Added to ${areas.find((a) => a.id === plan.areaId)?.name ?? "Everything else"}`,
			{ action: { label: "Undo", onClick: undo } },
		);
	const unticked = (text: string, undo: () => void) =>
		toast(`Unticked ${text}`, { action: { label: "Undo", onClick: undo } });
	const finishOn = (plan: Plan, day: Day, winId = newId()) => {
		const next = { id: newId(), stepIds: plan.steps.map(newId) };
		finishPlan.mutate({ id: plan.id, day, winId, next });
		return { winId, next };
	};
	return {
		finish: (plan: Plan, day: Day) => {
			const { winId, next } = finishOn(plan, day);
			added(plan, () => {
				if (plan.repeat) removePlan.mutate({ id: next.id });
				removeWin.mutate({ id: winId });
				// It was turned into one that's just once.
				if (plan.repeat) updatePlan.mutate(plan);
			});
		},
		reopen: (plan: Plan, winId: string, day: Day) => {
			removeWin.mutate({ id: winId });
			unticked(plan.text, () => finishOn(plan, day, winId));
		},
		tick: (plan: Plan, { id: stepId, text, winId, doneOn }: Step, day: Day) => {
			const step = { id: plan.id, stepId, winId: newId() };
			if (doneOn && isStepDone(plan, { doneOn }, day)) {
				tickStep.mutate({ ...step, day: null });
				unticked(text, () =>
					tickStep.mutate({
						...step,
						day: doneOn,
						winId: winId ?? step.winId,
					}),
				);
				return;
			}
			tickStep.mutate({ ...step, day });
			const undo = () => tickStep.mutate({ ...step, day: null });
			// It isn't logged anywhere else until the whole plan is done.
			if (plan.countSteps) added(plan, undo);
		},
	};
}

/**
 * A plan, with its steps as a trail to follow. It looks the same everywhere it's shown, so it can be
 * told apart from habits and one-offs.
 */
export function PlanCard({
	plan,
	steps = plan.steps,
	day,
	today,
	when,
	onEdit,
	onTick,
	control,
}: {
	plan: Plan;
	/** Only some of them, for a day that's not the plan's own. */
	steps?: Step[];
	/** The day it's seen from. */
	day: Day;
	today: Day;
	when?: string;
	onEdit?: () => void;
	/** Missing when they can't be ticked now. */
	onTick?: (step: Step) => void;
	/** What's at the end of its first line. */
	control?: React.ReactNode;
}) {
	const dates = useDates();
	const done = steps.filter((s) => isStepDone(plan, s, day)).length;
	const total = plan.steps.length;
	const title = (
		<>
			<ListChecksIcon className="mt-0.5 size-5 shrink-0" />
			<span className="min-w-0">
				<span className="wrap-anywhere block text-lg leading-tight">
					{plan.text}
				</span>
				{when && <span className="mt-0.5 block text-sm">{when}</span>}
				{total > 0 && (
					<span className="mt-0.5 block text-(--soft) text-sm">
						{done === total && control && !plan.winId
							? "Every step is done. Tick the plan to finish it."
							: `${done} of ${plural(total, "step")}${plan.countSteps || plan.winId ? "" : ". Counts once it’s all done."}`}
					</span>
				)}
			</span>
		</>
	);
	const titleClass = "flex min-h-11 min-w-0 flex-1 gap-2.5 py-1.5 text-left";
	return (
		<>
			<div className="flex items-center justify-between gap-4">
				{onEdit ? (
					<button
						type="button"
						aria-haspopup="dialog"
						onClick={onEdit}
						className={titleClass}
					>
						{title}
					</button>
				) : (
					<div className={titleClass}>{title}</div>
				)}
				{control}
			</div>
			{steps.length > 0 && (
				<ol className="mb-1">
					{steps.map((step) => {
						const isDone = isStepDone(plan, step, day);
						const line = (
							<>
								<span
									className={cn(
										"relative grid size-5 shrink-0 place-items-center rounded-full border-2 border-foreground bg-white [&_svg]:size-3 [&_svg]:stroke-4",
										isDone && "bg-foreground text-white",
									)}
								>
									{isDone && <CheckIcon />}
								</span>
								<span
									className={cn(
										"wrap-anywhere min-w-0 flex-1 leading-tight",
										isDone && "text-(--soft)",
									)}
								>
									{step.text}
								</span>
								{step.day && !isDone && (
									<span
										className={cn(
											"shrink-0 text-right text-sm",
											step.day <= today ? "font-semibold" : "text-(--soft)",
										)}
									>
										{capital(describeDay(step.day, today, dates) ?? "today")}
										{step.time && `, ${step.time}`}
									</span>
								)}
							</>
						);
						const className =
							"flex min-h-11 w-full items-center gap-2.5 py-1.5 text-left";
						return (
							<li
								key={step.id}
								// The trail: from the step before, and on to the next one.
								className="relative before:absolute before:top-0 before:left-2.25 before:h-1/2 before:w-0.5 before:bg-foreground/30 after:absolute after:top-1/2 after:bottom-0 after:left-2.25 after:w-0.5 after:bg-foreground/30 first:before:hidden last:after:hidden"
							>
								{onTick ? (
									<button
										type="button"
										aria-pressed={isDone}
										onClick={() => onTick(step)}
										className={cn("relative z-1", className)}
									>
										{line}
									</button>
								) : (
									<div className={cn("relative z-1", className)}>
										{line}
										{isDone && <span className="sr-only">Done</span>}
									</div>
								)}
							</li>
						);
					})}
				</ol>
			)}
		</>
	);
}

/** The circle that finishes a plan, or opens it again. */
export const PlanCircle = ({
	plan,
	done = false,
	onClick,
}: {
	plan: Plan;
	done?: boolean;
	onClick: () => void;
}) => (
	<button
		type="button"
		aria-label={`Done: ${plan.text}`}
		aria-pressed={done}
		onClick={onClick}
		className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full"
	>
		<Circle filled={done}>{done && <CheckIcon />}</Circle>
	</button>
);

/** A plan in its area's folder, on one day: to tick if it's still going, or what was done of it. */
export function PlanRow({
	plan,
	areas,
	wins,
	day,
	today,
}: {
	plan: Plan;
	areas: Area[];
	wins: Tracked["wins"];
	day: Day;
	today: Day;
}) {
	const { finish, reopen, tick } = usePlanTicks(areas);
	const win = wins.find((w) => w.id === plan.winId && w.day === day);
	const isLive = !plan.winId && day === today;
	return (
		<li className="py-2.5">
			<div className="rounded-xl bg-white/70 px-3.5 py-1">
				<PlanCard
					plan={plan}
					steps={
						win || isLive
							? plan.steps
							: plan.steps.filter((s) => s.doneOn === day)
					}
					day={day}
					today={today}
					onTick={plan.winId ? undefined : (step) => tick(plan, step, day)}
					control={
						win ? (
							<PlanCircle
								plan={plan}
								done
								onClick={() => reopen(plan, win.id, day)}
							/>
						) : (
							isLive &&
							canFinish(plan, today) && (
								<PlanCircle plan={plan} onClick={() => finish(plan, today)} />
							)
						)
					}
				/>
			</div>
		</li>
	);
}
