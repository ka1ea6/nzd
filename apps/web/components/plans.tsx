"use client";

import { Collapsible } from "@base-ui/react/collapsible";
import {
	addDays,
	type Day,
	daysBetween,
	isPlannedOn,
	isStepDone,
	MAX_STEPS,
	nextUp,
	planDay,
	REPEATS,
	type Repeat,
} from "@nzd/db/rules";
import { ChevronRightIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Back } from "@/components/back";
import { DayAndWeek } from "@/components/calendar";
import { DateButton, DateField } from "@/components/date-field";
import { Cards, Pills } from "@/components/fields";
import { Grip } from "@/components/grip";
import {
	canFinish,
	describeDay,
	isForNow,
	PlanCard,
	PlanCircle,
	usePlanTicks,
} from "@/components/plan-card";
import { Sheet } from "@/components/reveal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { newId } from "@/lib/changes";
import { areaHex, tint } from "@/lib/colors";
import { useDates } from "@/lib/dates";
import { capital, dayCalendar } from "@/lib/describe";
import { type Dates, plural } from "@/lib/format";
import type { Area, Plan } from "@/lib/types";
import { useLocalDay } from "@/lib/use-local-day";
import { useTrack, useTracked } from "@/lib/use-track";
import { cn } from "@/lib/utils";

const WHEN = ["today", "tomorrow", "another day"] as const;

/** `day` is one it falls on. */
const describeRepeat = (repeat: Repeat, day: Day, dates: Dates) =>
	`every ${repeat === "week" ? dates.weekday(day) : repeat}`;

/** Those for a day still to come, or with a step for it. */
export const plannedOn = (plans: Plan[], day: Day, today: Day) =>
	plans.filter(
		(plan) =>
			!plan.winId &&
			(isPlannedOn(plan, day, today) ||
				plan.steps.some((s) => s.day === day && !isStepDone(plan, s, today))),
	);

/** A step being written. */
type Draft = Plan["steps"][number];
const EMPTY = { text: "", day: null, time: null, winId: null, doneOn: null };

/** The steps of a plan, in its form. Each can have a day of its own, unless the plan repeats. */
function StepFields({
	steps,
	onChange,
	hasDays,
	today,
}: {
	steps: Draft[];
	onChange: (steps: Draft[]) => void;
	hasDays: boolean;
	today: Day;
}) {
	const [added, setAdded] = useState("");
	const isFull = steps.length >= MAX_STEPS;
	const add = () => {
		if (isFull) return;
		const id = newId();
		onChange([...steps, { id, ...EMPTY }]);
		setAdded(id);
	};
	const edit = (id: string, change: Partial<Draft>) =>
		onChange(steps.map((s) => (s.id === id ? { ...s, ...change } : s)));
	return (
		<fieldset>
			<legend className="mb-1.5">Steps</legend>
			{steps.length > 0 && (
				<ol className="mb-2 grid gap-2">
					{steps.map(({ id, text, day, time }, i) => (
						<li key={id} className="flex gap-2">
							<Grip
								name="step"
								list={steps}
								at={i}
								onChange={onChange}
								className="-mr-2 -ml-2"
							/>
							<Input
								aria-label={`Step ${i + 1}`}
								value={text}
								onChange={(event) => edit(id, { text: event.target.value })}
								onKeyDown={(event) => {
									if (event.key !== "Enter") return;
									// Enter goes on to the next one, rather than saving halfway.
									event.preventDefault();
									if (text.trim()) add();
								}}
								autoFocus={id === added}
								maxLength={200}
								autoComplete="off"
								className="flex-1"
							/>
							{hasDays && (
								<DateButton
									label={`Day for step ${i + 1}`}
									value={day ?? ""}
									onChange={(d) =>
										edit(id, d ? { day: d } : { day: null, time: null })
									}
									time={time ?? ""}
									onTime={(t) => edit(id, { time: t || null })}
									today={today}
									// One left from an earlier day can keep it.
									min={day && day < today ? day : today}
									empty="No date"
								/>
							)}
							<button
								type="button"
								aria-label={`Remove step ${i + 1}`}
								onClick={() => onChange(steps.filter((s) => s.id !== id))}
								className="-mr-2 -ml-2 grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground"
							>
								<XIcon className="size-4.5" />
							</button>
						</li>
					))}
				</ol>
			)}
			<Button variant="outline" size="sm" disabled={isFull} onClick={add}>
				Add a step
			</Button>
		</fieldset>
	);
}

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
	const [steps, setSteps] = useState<Draft[]>(plan?.steps ?? []);
	const [countSteps, setCountSteps] = useState(plan?.countSteps ?? true);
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
					countSteps,
					steps: steps
						.filter((s) => s.text.trim())
						// One that was done but didn't count needs a one-off if it does now.
						.map((s) =>
							countSteps && s.doneOn ? { ...s, winId: s.winId ?? newId() } : s,
						),
				};
				if (plan)
					updatePlan.mutate({
						id: plan.id,
						...fields,
						// Only a new day or repeat starts it over.
						...(day === due &&
							fields.repeat === plan.repeat && {
								day: plan.day,
								doneUntil: plan.doneUntil,
							}),
					});
				else addPlan.mutate({ id: newId(), ...fields });
				onDone();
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
			<StepFields
				steps={steps}
				onChange={setSteps}
				hasDays={!repeat}
				today={today}
			/>
			{steps.length > 0 && (
				<label className="-my-2 flex min-h-11 items-center gap-3">
					<span className="flex-1">
						Count every step
						<span className="block text-muted-foreground text-sm">
							{countSteps
								? "Each one you tick is a step forward."
								: "Only the whole plan counts, once it’s done."}
						</span>
					</span>
					<input
						type="checkbox"
						role="switch"
						checked={countSteps}
						aria-checked={countSteps}
						onChange={(event) => setCountSteps(event.target.checked)}
						className="relative h-7 w-12 shrink-0 appearance-none rounded-full bg-input transition-colors before:absolute before:top-1 before:left-1 before:size-5 before:rounded-full before:bg-white before:transition-transform checked:bg-foreground checked:before:translate-x-5 motion-reduce:before:transition-none"
					/>
				</label>
			)}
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
			<Button type="submit">{plan ? "Save" : "Add to plans"}</Button>
			{plan && (
				<div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
					{plan.repeat && (
						<Button
							variant="outline"
							onClick={() => {
								updatePlan.mutate({
									...plan,
									doneUntil: due,
									steps: plan.steps.map((s) => ({
										...s,
										winId: null,
										doneOn: null,
									})),
								});
								onDone();
							}}
						>
							Skip {due === today ? "today" : dates.shortDay(due)}
						</Button>
					)}
					<Button
						variant="link"
						onClick={() => {
							removePlan.mutate({ id: plan.id });
							toast(`Removed ${plan.text}`, {
								action: { label: "Undo", onClick: () => addPlan.mutate(plan) },
							});
							onDone();
						}}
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
 * come: just that day's. For one area: all of its own, on the area's page.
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
	const plans = all.filter((p) => !p.winId && (!isArea || p.areaId === areaId));
	const dates = useDates();
	const { updatePlan } = useTrack();
	const { finish, tick } = usePlanTicks(areas);
	const isToday = day === today;
	const [open, setOpen] = useState(false);
	const [editing, setEditing] = useState<Plan>();
	const show = (plan?: Plan) => {
		setEditing(plan);
		setOpen(true);
	};

	const describe = (plan: Plan) => {
		const due = planDay(plan, today);
		return capital(
			[
				// On a day it's not for, it's there for one of its steps.
				(isToday || !isPlannedOn(plan, day, today)) &&
					(describeDay(due, today, dates) ?? (isArea && "today")),
				plan.repeat && describeRepeat(plan.repeat, due, dates),
			]
				.filter(Boolean)
				.join(", "),
		);
	};
	const moveToToday = (plan: Plan) => {
		updatePlan.mutate({ ...plan, day: today });
		toast(`Moved ${plan.text} to today`, {
			action: { label: "Undo", onClick: () => updatePlan.mutate(plan) },
		});
	};
	const list = (some: Plan[]) => (
		<ul className={cn("grid gap-2.5", !isArea && "md:grid-cols-2")}>
			{some.map((plan) => {
				const isDue = planDay(plan, today) <= today;
				return (
					<li
						key={plan.id}
						className="tile py-2!"
						style={tint(areaHex(areas.find((a) => a.id === plan.areaId)))}
					>
						<PlanCard
							plan={plan}
							day={today}
							today={today}
							when={describe(plan)}
							onEdit={() => show(plan)}
							// The steps of one that repeats are for that time only, so they wait for it.
							onTick={
								isToday && (isDue || !plan.repeat)
									? (step) => tick(plan, step, today)
									: undefined
							}
							control={
								isToday &&
								(canFinish(plan, today) ? (
									<PlanCircle plan={plan} onClick={() => finish(plan, today)} />
								) : (
									// One that repeats keeps its days.
									!plan.repeat && (
										<Button
											variant="outline"
											size="sm"
											aria-label={`Move to today: ${plan.text}`}
											onClick={() => moveToToday(plan)}
										>
											Move to today
										</Button>
									)
								))
							}
						/>
					</li>
				);
			})}
		</ul>
	);

	const byDay = plans.toSorted((a, b) =>
		nextUp(a, today).localeCompare(nextUp(b, today)),
	);
	const now = isArea
		? byDay
		: isToday
			? byDay.filter((p) => isForNow(p, today))
			: plannedOn(plans, day, today);
	const later =
		isToday && !isArea ? byDay.filter((p) => !isForNow(p, today)) : [];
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
	const data = useTracked();
	const away = daysBetween(today, day);
	return (
		<>
			<div className="pt-4 md:pt-8">
				<div className="mb-5">
					<Back />
				</div>
				<h1 className="mb-4">
					{away === 1 ? "Tomorrow" : `In ${plural(away, "day")}`}
				</h1>
				<DayAndWeek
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
