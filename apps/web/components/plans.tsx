"use client";

import { Collapsible } from "@base-ui/react/collapsible";
import {
	addDays,
	type Day,
	daysBetween,
	isPlannedOn,
	planDay,
	REPEATS,
	type Repeat,
} from "@nzd/db/rules";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CheckIcon, ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Back } from "@/components/back";
import { Week } from "@/components/calendar";
import { DateField } from "@/components/date-field";
import { Cards, Pills } from "@/components/fields";
import { Circle } from "@/components/habit-row";
import { Sheet } from "@/components/reveal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { areaHex, tint } from "@/lib/colors";
import { useDates } from "@/lib/dates";
import { capital, dayCalendar } from "@/lib/describe";
import { type Dates, plural } from "@/lib/format";
import { useTRPC } from "@/lib/trpc/client";
import type { Area, Plan } from "@/lib/types";
import { useLocalDay } from "@/lib/use-local-day";
import { useTrack } from "@/lib/use-track";
import { cn } from "@/lib/utils";

const WHEN = ["today", "tomorrow", "another day"] as const;

/** `day` is one it falls on. */
const describeRepeat = (repeat: Repeat, day: Day, dates: Dates) =>
	`every ${repeat === "week" ? dates.weekday(day) : repeat}`;

export const plannedOn = (plans: Plan[], day: Day, today: Day) =>
	plans.filter((plan) => isPlannedOn(plan, day, today));

function PlanForm({
	plan,
	startOn,
	startIn,
	areas,
	today,
	onDone,
}: {
	plan?: Plan;
	/** The day a new one starts out on. */
	startOn: Day;
	/** The area a new one starts out in. */
	startIn?: string | null;
	areas: Area[];
	today: Day;
	onDone: () => void;
}) {
	const { addPlan, updatePlan, removePlan } = useTrack();
	const dates = useDates();
	const tomorrow = addDays(today, 1);
	const due = plan ? planDay(plan, today) : startOn;
	const [text, setText] = useState(plan?.text ?? "");
	const [areaId, setAreaId] = useState((plan ? plan.areaId : startIn) ?? "");
	// One left from an earlier day keeps that day unless it's moved.
	const [day, setDay] = useState(due);
	const [other, setOther] = useState(day > tomorrow);
	// Added from a day's own page, so the day is already picked.
	const picked = !plan && startOn > today;
	const [repeat, setRepeat] = useState<Repeat | "">(plan?.repeat ?? "");
	const pending =
		addPlan.isPending || updatePlan.isPending || removePlan.isPending;
	return (
		<form
			className="grid gap-5"
			onSubmit={(event) => {
				event.preventDefault();
				const fields = {
					text,
					areaId: areaId || null,
					repeat: repeat || null,
					day,
					doneUntil: null,
				};
				if (plan)
					updatePlan.mutate(
						{
							id: plan.id,
							...fields,
							// Only a new day or repeat starts it over.
							...(day === due &&
								fields.repeat === plan.repeat && {
									day: plan.day,
									doneUntil: plan.doneUntil,
								}),
						},
						{ onSuccess: onDone },
					);
				else addPlan.mutate(fields, { onSuccess: onDone });
			}}
		>
			{picked && (
				<p className="-mt-3 text-muted-foreground">{dates.longDay(day)}</p>
			)}
			<div className="grid gap-1.5">
				<label htmlFor="plan-text">What do you want to do?</label>
				<Input
					id="plan-text"
					value={text}
					onChange={(event) => setText(event.target.value)}
					required
					maxLength={200}
					autoComplete="off"
				/>
			</div>
			{!picked && (
				<fieldset>
					<legend className="mb-1.5">When</legend>
					<Pills
						name="plan-when"
						value={other ? WHEN[2] : day === tomorrow ? WHEN[1] : WHEN[0]}
						onChange={(when) => {
							setOther(when === "another day");
							setDay(
								when === "today"
									? today
									: when === "tomorrow"
										? tomorrow
										: addDays(today, 2),
							);
						}}
						options={WHEN}
					/>
				</fieldset>
			)}
			{!picked && other && (
				<DateField
					label="Day"
					value={day}
					onChange={setDay}
					today={today}
					min={today}
				/>
			)}
			<Cards
				legend="How often"
				name="plan-repeat"
				value={repeat}
				onChange={setRepeat}
				options={[
					{ value: "", label: "Just once" },
					...REPEATS.map((r) => ({
						value: r,
						label: capital(describeRepeat(r, day, dates)),
					})),
				]}
			/>
			{areas.length > 0 && (
				<Cards
					legend="Area"
					name="plan-area"
					value={areaId}
					onChange={setAreaId}
					options={[
						...areas.map((a) => ({
							value: a.id,
							label: a.name,
							color: areaHex(a),
						})),
						{ value: "", label: "No area", color: areaHex() },
					]}
				/>
			)}
			<Button type="submit" disabled={pending}>
				{plan ? "Save" : "Add to plans"}
			</Button>
			{plan && (
				<div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
					{plan.repeat && (
						<Button
							variant="outline"
							disabled={pending}
							onClick={() =>
								updatePlan.mutate(
									{ ...plan, doneUntil: due },
									{ onSuccess: onDone },
								)
							}
						>
							Skip {due === today ? "today" : dates.shortDay(due)}
						</Button>
					)}
					<Button
						variant="link"
						disabled={pending}
						onClick={() =>
							removePlan.mutate(
								{ id: plan.id },
								{
									onSuccess: () => {
										const { id: _, ...fields } = plan;
										toast(`Removed ${plan.text}`, {
											action: {
												label: "Undo",
												onClick: () => addPlan.mutate(fields),
											},
										});
										onDone();
									},
								},
							)
						}
					>
						Remove this plan
					</Button>
				</div>
			)}
		</form>
	);
}

/**
 * One-offs that aren't done yet. For today: those to tick, then the ones coming up. For a day to
 * come: just that day's. For one area: all of its own, as plain lines on the area's page.
 */
export function Plans({
	plans: all,
	areas,
	today,
	day = today,
	areaId,
}: {
	plans: Plan[];
	areas: Area[];
	today: Day;
	day?: Day;
	/** Null is outside any area. */
	areaId?: string | null;
}) {
	const isArea = areaId !== undefined;
	const plans = isArea ? all.filter((p) => p.areaId === areaId) : all;
	const dates = useDates();
	const { finishPlan, addPlan, updatePlan, removeWin } = useTrack();
	const isToday = day === today;
	const [open, setOpen] = useState(false);
	const [editing, setEditing] = useState<Plan>();
	const show = (plan?: Plan) => {
		setEditing(plan);
		setOpen(true);
	};

	const describeDay = (due: Day) => {
		const away = daysBetween(today, due);
		if (away > 0) return away === 1 ? "tomorrow" : dates.longDay(due);
		if (away === 0) return null;
		return away === -1 ? "from yesterday" : `from ${plural(-away, "day")} ago`;
	};
	const describe = (plan: Plan) => {
		const due = planDay(plan, today);
		return capital(
			[
				isToday && (describeDay(due) ?? (isArea && "today")),
				plan.repeat && describeRepeat(plan.repeat, due, dates),
			]
				.filter(Boolean)
				.join(", "),
		);
	};
	const finish = (plan: Plan, area?: Area) =>
		finishPlan.mutate(
			{ id: plan.id, day: today },
			{
				onSuccess: (winId) =>
					// Its folder may be closed, so say where it went.
					toast(`Added to ${area?.name ?? "Everything else"}`, {
						action: {
							label: "Undo",
							onClick: () =>
								// One that repeats is still there, so it only moves back.
								(plan.repeat ? updatePlan : addPlan).mutateAsync(plan).then(
									() => removeWin.mutate({ id: winId }),
									() => {}, // already said
								),
						},
					}),
			},
		);
	const moveToToday = (plan: Plan) =>
		// A promise, since its line is gone or elsewhere by the time it's saved.
		updatePlan.mutateAsync({ ...plan, day: today }).then(
			() =>
				toast(`Moved ${plan.text} to today`, {
					action: { label: "Undo", onClick: () => updatePlan.mutate(plan) },
				}),
			() => {}, // already said
		);
	const list = (some: Plan[]) => (
		<ul className={isArea ? "border-t" : "grid gap-2.5 md:grid-cols-2"}>
			{some.map((plan) => {
				const area = areas.find((a) => a.id === plan.areaId);
				const when = describe(plan);
				const isDue = planDay(plan, today) <= today;
				const ticked =
					finishPlan.isPending && finishPlan.variables.id === plan.id;
				return (
					<li
						key={plan.id}
						className={cn(
							"flex items-center justify-between gap-4",
							isArea ? "border-b py-2" : "tile py-2!",
						)}
						style={tint(areaHex(area))}
					>
						<button
							type="button"
							aria-haspopup="dialog"
							onClick={() => show(plan)}
							className="min-h-11 min-w-0 flex-1 text-left"
						>
							<span className="wrap-anywhere block text-lg leading-tight">
								{plan.text}
							</span>
							{when && <span className="mt-0.5 block text-sm">{when}</span>}
						</button>
						{/* One that repeats keeps its days. */}
						{isToday && !isDue && !plan.repeat && (
							<Button
								variant="outline"
								size="sm"
								aria-label={`Move to today: ${plan.text}`}
								disabled={updatePlan.isPending}
								onClick={() => moveToToday(plan)}
							>
								Move to today
							</Button>
						)}
						{isToday && isDue && (
							<button
								type="button"
								aria-label={`Done: ${plan.text}`}
								disabled={finishPlan.isPending}
								onClick={() => finish(plan, area)}
								className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full"
							>
								<Circle filled={ticked}>{ticked && <CheckIcon />}</Circle>
							</button>
						)}
					</li>
				);
			})}
		</ul>
	);

	const byDay = plans
		.map((plan) => ({ plan, due: planDay(plan, today) }))
		.sort((a, b) => a.due.localeCompare(b.due));
	const now = isArea
		? byDay.map((p) => p.plan)
		: isToday
			? byDay.filter((p) => p.due <= today).map((p) => p.plan)
			: plannedOn(plans, day, today);
	const later =
		isToday && !isArea
			? byDay.filter((p) => p.due > today).map((p) => p.plan)
			: [];
	return (
		<section className={cn(!isArea && "mt-10")}>
			<div className="mb-4 flex items-center justify-between gap-4">
				<h2>{isArea ? "Coming up" : "Plans"}</h2>
				<Button variant="outline" size="sm" onClick={() => show()}>
					Plan something
				</Button>
			</div>
			{now.length ? (
				list(now)
			) : (
				<p className="text-muted-foreground">
					{isToday && !isArea
						? "Nothing planned for today."
						: "Nothing planned yet."}
				</p>
			)}
			{later.length > 0 && (
				<Collapsible.Root className="mt-2">
					<Collapsible.Trigger className="group flex min-h-11 items-center gap-1.5 font-semibold">
						{later.length} coming up
						<ChevronRightIcon className="size-4 transition-transform duration-300 group-data-panel-open:rotate-90 motion-reduce:transition-none" />
					</Collapsible.Trigger>
					<Collapsible.Panel className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-300 ease-in-out data-ending-style:h-0 data-starting-style:h-0 motion-reduce:transition-none">
						{list(later)}
					</Collapsible.Panel>
				</Collapsible.Root>
			)}
			<Sheet
				open={open}
				onOpenChange={setOpen}
				title={editing ? "Edit plan" : "Plan something"}
			>
				<PlanForm
					key={editing?.id}
					plan={editing}
					startOn={day}
					startIn={areaId}
					areas={areas}
					today={today}
					onDone={() => setOpen(false)}
				/>
			</Sheet>
		</section>
	);
}

/** A day that hasn't come yet. All there is to do is plan it. */
export function DayToCome({
	today,
	day,
	joined,
}: {
	today: Day;
	day: Day;
	joined: Day;
}) {
	useLocalDay(today);
	const dates = useDates();
	const { data } = useSuspenseQuery(useTRPC().tracked.queryOptions());
	const away = daysBetween(today, day);
	return (
		<>
			<div className="grid items-end gap-x-12 gap-y-6 pt-4 md:grid-cols-[1fr_25rem] md:pt-8">
				<div>
					<div className="mb-5">
						<Back />
					</div>
					<h1>{away === 1 ? "Tomorrow" : `In ${plural(away, "day")}`}</h1>
					<p className="mt-3 text-lg text-muted-foreground leading-snug">
						{dates.longDay(day)}
					</p>
				</div>
				<Week
					{...dayCalendar(data, joined, today)}
					day={day}
					dates={dates}
					planned={(d) => plannedOn(data.plans, d, today).length}
				/>
			</div>
			<Plans plans={data.plans} areas={data.areas} today={today} day={day} />
		</>
	);
}
