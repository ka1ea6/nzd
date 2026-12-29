import {
	type Day,
	daysBetween,
	finishLine,
	MAX_MILESTONES,
	nextMilestone,
} from "@nzd/db/rules";
import {
	CheckIcon,
	ChevronRightIcon,
	FlagIcon,
	InfinityIcon,
	XIcon,
} from "lucide-react";
import { Fragment, useState } from "react";
import { toast } from "sonner";
import { DateField } from "@/components/date-field";
import { Cards } from "@/components/fields";
import { Grip } from "@/components/grip";
import { Circle, rowClass } from "@/components/habit-row";
import { Ask, Sheet } from "@/components/reveal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { newId } from "@/lib/changes";
import { areaHex, tint } from "@/lib/colors";
import { useDates } from "@/lib/dates";
import { dayAndYear, plural } from "@/lib/format";
import type { Area, Goal, Milestone } from "@/lib/types";
import { useTrack } from "@/lib/use-track";
import { cn } from "@/lib/utils";

/** A goal is called what its finish line is, or has a name if it's open-ended. */
const goalName = (goal: Goal) => goal.name ?? finishLine(goal)?.text ?? "";
const finishedOn = (goal: Goal) => finishLine(goal)?.reachedOn;

/** What a milestone says about its goal. */
export const partOf = (goal: Goal) =>
	`${goal.name === null ? "On the way to" : "Part of"} ${goalName(goal)}`;

/** Reaches a milestone today, or takes that back. Each says so with a way back. */
function useReach(today: Day) {
	const { reachMilestone, removeWin } = useTrack();
	return {
		/** The next one takes its place at once, so a second quick tap has to wait. */
		isPending: reachMilestone.isPending,
		reach: ({ id, text }: Milestone, isFinish: boolean) => {
			const winId = newId();
			reachMilestone.mutate({ id, day: today, winId });
			toast(`${isFinish ? "Finished" : "Reached"} ${text}`, {
				action: {
					label: "Undo",
					onClick: () => removeWin.mutate({ id: winId }),
				},
			});
		},
		/** Its one-off goes, and with it the day it was reached. */
		unreach: ({ id, text, winId, reachedOn }: Milestone) => {
			if (!winId || !reachedOn) return;
			removeWin.mutate({ id: winId });
			toast(`Unchecked ${text}`, {
				action: {
					label: "Undo",
					onClick: () => reachMilestone.mutate({ id, day: reachedOn, winId }),
				},
			});
		},
	};
}

/** The next milestone, as a line in its area's folder. */
export function NextMilestoneRow({ goal, today }: { goal: Goal; today: Day }) {
	const { reach, isPending } = useReach(today);
	const next = nextMilestone(goal);
	if (!next) return null;
	const isFinish = next === finishLine(goal);
	return (
		<li>
			<button
				type="button"
				disabled={isPending}
				onClick={() => reach(next, isFinish)}
				className={cn(rowClass, "py-2")}
			>
				<span className="flex min-w-0 items-center gap-3">
					<FlagIcon className="size-5 shrink-0" />
					<span className="min-w-0">
						<span className="wrap-anywhere block">{next.text}</span>
						<span className="wrap-anywhere mt-0.5 block text-(--soft) text-sm">
							{isFinish ? "The finish line" : partOf(goal)}
						</span>
					</span>
				</span>
				<Circle />
			</button>
		</li>
	);
}

/** One stop on the path in the form: a dot, the line down to the next one, and a field. */
function Stop({
	isFilled,
	isLast,
	isField,
	icon,
	className,
	children,
}: {
	isFilled?: boolean;
	isLast?: boolean;
	/** Beside a text field, so the dot sits lower, with a bit of line above it. */
	isField?: boolean;
	icon?: React.ReactNode;
	className?: string;
	children: React.ReactNode;
}) {
	return (
		<li className={cn("relative flex gap-3.5", !isLast && "pb-5", className)}>
			{isField && (
				<span
					aria-hidden="true"
					className="absolute top-0 left-3 h-2 w-1 bg-foreground/20"
				/>
			)}
			{!isLast && (
				<span
					aria-hidden="true"
					className={cn(
						"absolute bottom-0 left-3 w-1 bg-foreground/20",
						isField ? "top-9" : "top-7",
					)}
				/>
			)}
			<span
				aria-hidden="true"
				className={cn(
					"grid size-7 shrink-0 place-items-center rounded-full border-2 [&_svg]:size-4 [&_svg]:stroke-3",
					isField && "mt-2",
					isFilled
						? "border-foreground bg-foreground text-white"
						: "border-foreground/40",
				)}
			>
				{icon}
			</span>
			<div className={cn("min-w-0 flex-1", !isField && "pt-0.5")}>
				{children}
			</div>
		</li>
	);
}

/** More dots than this run into each other on a phone. */
const MAX_DOTS = 8;

/**
 * How far along a goal is: a dot for each milestone, then the finish line. One that's open-ended
 * fades out instead. The list under it says the same in words.
 */
function Track({ goal }: { goal: Goal }) {
	const finish = finishLine(goal);
	const between = goal.milestones.filter((m) => m !== finish);
	const reached = between.filter((m) => m.reachedOn).length;
	const line = "h-1 flex-1";
	const ahead = finish
		? "bg-foreground/20"
		: "bg-linear-to-r from-foreground/25 to-transparent";
	return (
		<div
			role="img"
			aria-label={`${reached} of ${plural(between.length, "milestone")} reached`}
			className="mt-3.5 flex h-5 items-center"
		>
			{between.length > MAX_DOTS ? (
				<>
					<span
						className="h-1.5 rounded-full bg-foreground"
						style={{ flexGrow: reached }}
					/>
					<span
						className={cn("h-1", ahead)}
						// Some of it always shows, since there's more to come.
						style={{ flexGrow: between.length - reached || 1 }}
					/>
				</>
			) : (
				<>
					{between.length === 0 && <span className={cn(line, ahead)} />}
					{between.map((m, i) => (
						<Fragment key={m.id}>
							<span
								className={cn(
									"size-4 shrink-0 rounded-full border-[2.5px]",
									m.reachedOn
										? "border-foreground bg-foreground"
										: m === nextMilestone(goal)
											? "border-foreground"
											: "border-foreground/35",
								)}
							/>
							<span
								className={cn(
									line,
									i === between.length - 1 && !finish
										? ahead
										: m.reachedOn
											? "bg-foreground"
											: "bg-foreground/20",
								)}
							/>
						</Fragment>
					))}
				</>
			)}
			{finish && <FlagIcon className="ml-1.5 size-5 shrink-0" />}
		</div>
	);
}

/** A goal: how far along it is and what's next, with the rest a tap away. */
function GoalCard({
	goal,
	hex,
	today,
	grip,
	onEdit,
	onAdd,
	onNew,
}: {
	goal: Goal;
	hex: string;
	today: Day;
	/** What moves it among the others. */
	grip?: React.ReactNode;
	onEdit: () => void;
	onAdd: () => void;
	/** Set if there's nothing else to work towards. */
	onNew?: () => void;
}) {
	const dates = useDates();
	const { reach, unreach, isPending } = useReach(today);
	const { start, startedOn, aimFor, milestones } = goal;
	const name = goalName(goal);
	const next = nextMilestone(goal);
	const finish = finishLine(goal);
	const finished = finish?.reachedOn;
	const on = (day: Day) => dayAndYear(day, today, dates);
	const count = milestones.length - (finish ? 1 : 0);
	const line =
		"flex items-center justify-between gap-4 border-foreground/15 border-t";
	const soft = "shrink-0 text-(--soft) text-sm";
	return (
		<li
			className="tile py-0!"
			style={{
				...tint(hex),
				// Paler while there's still some way to go.
				background: finished ? hex : `color-mix(in oklab, ${hex} 38%, #fff)`,
			}}
		>
			<div className="pt-4 pb-3.5">
				<div className="flex items-baseline justify-between gap-4">
					<h3 className="wrap-anywhere min-w-0 flex-1 text-xl">{name}</h3>
					{(!finish || (aimFor && !finished)) && (
						<span className={soft}>
							{aimFor && finish ? `by ${on(aimFor)}` : "Open-ended"}
						</span>
					)}
					{grip}
				</div>
				{finished ? (
					<p className="mt-1">
						Finished {finished === today ? "today" : on(finished)},{" "}
						{plural(Math.max(1, daysBetween(startedOn, finished)), "day")} from
						the start
					</p>
				) : (
					<Track goal={goal} />
				)}
			</div>
			{next && (
				<div className={cn(line, "py-2.5")}>
					<span className="min-w-0">
						<span className="block text-(--soft) text-sm">
							{next === finish ? "The finish line" : "Next"}
						</span>
						<b className="wrap-anywhere block font-semibold text-lg leading-tight">
							{next.text}
						</b>
					</span>
					<button
						type="button"
						aria-label={`${next === finish ? "Finished" : "Reached"} it: ${next.text}`}
						disabled={isPending}
						onClick={() => reach(next, next === finish)}
						className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full"
					>
						<Circle />
					</button>
				</div>
			)}
			{!next && !finish && (
				<div className={cn(line, "py-2.5")}>
					<b className="font-semibold text-lg leading-tight">What’s next?</b>
					<Button
						variant="outline"
						size="sm"
						aria-label={`Add a milestone to ${name}`}
						onClick={onAdd}
					>
						Add a milestone
					</Button>
				</div>
			)}
			{finished && onNew && (
				<div className={cn(line, "py-3")}>
					<Button size="sm" onClick={onNew}>
						Set the next goal
					</Button>
				</div>
			)}
			<details className="group">
				<summary
					className={cn(
						line,
						"min-h-11 list-none font-semibold text-sm [&::-webkit-details-marker]:hidden",
					)}
				>
					<span>
						{count === 0
							? "Details"
							: `${count === 1 ? "" : "All "}${plural(count, "milestone")}`}
						<span className="sr-only"> of {name}</span>
					</span>
					<ChevronRightIcon className="size-4 shrink-0 transition-transform group-open:rotate-90 motion-reduce:transition-none" />
				</summary>
				<ol>
					<li className={cn(line, "min-h-11 py-2")}>
						<span className="wrap-anywhere min-w-0 text-(--soft)">{start}</span>
						<span className={soft}>Started {on(startedOn)}</span>
					</li>
					{milestones.map((m) => (
						<li key={m.id} className={cn(line, "min-h-11 py-2")}>
							<span
								className={cn(
									"wrap-anywhere min-w-0",
									m.reachedOn && "font-semibold",
								)}
							>
								{m.text}
							</span>
							{m.reachedOn ? (
								<span className="flex shrink-0 items-center gap-1">
									<span className={soft}>
										{m.reachedOn === today ? "Today" : on(m.reachedOn)}
									</span>
									<button
										type="button"
										aria-pressed="true"
										aria-label={`Reached: ${m.text}`}
										onClick={() => unreach(m)}
										className="-my-2 -mr-2 grid size-11 place-items-center rounded-full"
									>
										<Circle filled>
											<CheckIcon />
										</Circle>
									</button>
								</span>
							) : (
								(m === finish || m === next) && (
									<span className={soft}>
										{m === finish ? "Finish line" : "Next"}
									</span>
								)
							)}
						</li>
					))}
				</ol>
				<div className="flex gap-2.5 border-foreground/15 border-t py-3">
					<Button
						variant="outline"
						size="sm"
						aria-label={`Edit ${name}`}
						onClick={onEdit}
					>
						Edit
					</Button>
					{next && !finish && (
						<Button
							variant="outline"
							size="sm"
							aria-label={`Add a milestone to ${name}`}
							onClick={onAdd}
						>
							Add a milestone
						</Button>
					)}
				</div>
			</details>
		</li>
	);
}

type Panel = {
	goal?: Goal;
	removing?: boolean;
	/** Opens on a new milestone, ready to type. */
	adding?: boolean;
};

/** An area's goals: the ones being worked on, then the finished ones. */
export function Goals({
	goals: all,
	area,
	today,
}: {
	goals: Goal[];
	area?: Area;
	today: Day;
}) {
	const { removeGoal, orderGoals } = useTrack();
	const [panel, setPanel] = useState<Panel>({});
	const [open, setOpen] = useState(false);
	const show = (next: Panel) => {
		setPanel(next);
		setOpen(true);
	};
	const close = () => setOpen(false);

	const goals = all.filter((g) => g.areaId === (area?.id ?? null));
	const active = goals.filter((g) => !finishedOn(g));
	const finished = goals
		.filter(finishedOn)
		.sort((a, b) => (finishedOn(b) ?? "").localeCompare(finishedOn(a) ?? ""));

	return (
		<section aria-labelledby="goals">
			<div className="mb-4 flex items-center justify-between gap-4">
				<h2 id="goals">Goals</h2>
				<Button variant="outline" size="sm" onClick={() => show({})}>
					Add a goal
				</Button>
			</div>
			{goals.length === 0 && (
				<p className="text-muted-foreground">
					Say where you are now and where you want to get to, then mark the
					milestones on the way.
				</p>
			)}
			<ul className="grid gap-2.5">
				{[...active, ...finished].map((goal, i) => (
					<GoalCard
						key={goal.id}
						goal={goal}
						hex={areaHex(area)}
						today={today}
						grip={
							i < active.length && (
								<Grip
									name={goalName(goal)}
									list={active}
									at={i}
									onChange={(goals) =>
										orderGoals.mutate({ ids: goals.map((g) => g.id) })
									}
									className="-my-3 -mr-2 -ml-2 self-center"
								/>
							)
						}
						onEdit={() => show({ goal })}
						onAdd={() => show({ goal, adding: true })}
						onNew={
							!active.length && goal === finished[0]
								? () => show({})
								: undefined
						}
					/>
				))}
			</ul>
			<Sheet
				open={open}
				onOpenChange={setOpen}
				title={
					panel.removing
						? "Remove this goal"
						: panel.goal
							? "Edit goal"
							: "Add a goal"
				}
			>
				{panel.goal && panel.removing ? (
					<Ask
						action="Remove"
						onCancel={() => show({ goal: panel.goal })}
						onConfirm={() => {
							if (panel.goal) removeGoal.mutate({ id: panel.goal.id });
							close();
						}}
					>
						{goalName(panel.goal)} goes, with the milestones you haven’t
						reached. The ones you have stay in your history.
					</Ask>
				) : (
					<GoalForm
						key={`${panel.goal?.id} ${panel.adding}`}
						goal={panel.goal}
						adding={panel.adding}
						areaId={area?.id ?? null}
						today={today}
						onDone={close}
						onRemove={() => show({ goal: panel.goal, removing: true })}
					/>
				)}
			</Sheet>
		</section>
	);
}

/** A milestone being written. */
type Draft = { id: string; isNew?: boolean; text: string; reached?: boolean };
const blank = (): Draft => ({ id: newId(), isNew: true, text: "" });

/** Laid out as the path itself, filled in from the start to the finish line. */
function GoalForm({
	goal,
	adding,
	areaId,
	today,
	onDone,
	onRemove,
}: {
	goal?: Goal;
	adding?: boolean;
	areaId: string | null;
	today: Day;
	onDone: () => void;
	onRemove: () => void;
}) {
	const { addGoal, updateGoal } = useTrack();
	const finish = goal && finishLine(goal);
	const [start, setStart] = useState(goal?.start ?? "");
	const [isOpen, setIsOpen] = useState(!!goal && !finish);
	/** The finish line, or the name of one that's open-ended. */
	const [end, setEnd] = useState(goal ? goalName(goal) : "");
	const [aimFor, setAimFor] = useState(goal?.aimFor ?? "");
	const [between, setBetween] = useState<Draft[]>(() => {
		if (!goal) return [blank(), blank()];
		const saved: Draft[] = goal.milestones
			.filter((m) => m !== finish)
			.map(({ id, text, reachedOn }) => ({
				id,
				text,
				reached: !!reachedOn,
			}));
		return adding ? [...saved, blank()] : saved;
	});
	const [added, setAdded] = useState(adding ? between.at(-1)?.id : undefined);
	const [endId] = useState(() => finish?.id ?? newId());
	const isFull = between.length + 1 >= MAX_MILESTONES;
	const add = () => {
		if (isFull) return;
		const next = blank();
		setBetween([...between, next]);
		setAdded(next.id);
	};
	const line = (
		<span
			aria-hidden="true"
			className="absolute inset-y-0 left-3 w-1 bg-foreground/20"
		/>
	);
	return (
		<form
			className="grid gap-5"
			onSubmit={(event) => {
				event.preventDefault();
				const fields = {
					name: isOpen ? end : null,
					start,
					aimFor: (!isOpen && aimFor) || null,
				};
				const milestones = between
					.filter((m) => m.text.trim())
					.map(({ id, text }) => ({ id, text }));
				if (!isOpen) milestones.push({ id: endId, text: end });
				// Going on after the finish line: it was still reached.
				else if (finish?.reachedOn)
					milestones.push({ id: finish.id, text: finish.text });
				if (goal) updateGoal.mutate({ id: goal.id, ...fields, milestones });
				else
					addGoal.mutate({
						id: newId(),
						...fields,
						areaId,
						startedOn: today,
						milestones,
					});
				onDone();
			}}
		>
			<ol>
				<Stop
					isFilled
					icon={<span className="size-2.5 rounded-full bg-white" />}
				>
					<label htmlFor="goal-start" className="block pb-1.5">
						Where are you now?
					</label>
					<Input
						id="goal-start"
						value={start}
						onChange={(event) => setStart(event.target.value)}
						required
						maxLength={200}
						autoComplete="off"
					/>
				</Stop>
				{between.length > 0 && (
					<li className="relative pb-1.5 pl-10.5">
						{line}
						Milestones on the way
					</li>
				)}
				{between.map((m, i) => (
					<Stop
						key={m.id}
						isField
						isFilled={m.reached}
						icon={m.reached && <CheckIcon />}
						className="pb-3"
					>
						<div className="flex">
							<Input
								aria-label={`Milestone ${i + 1}`}
								value={m.text}
								onChange={(event) =>
									setBetween(
										between.map((other) =>
											other === m ? { ...m, text: event.target.value } : other,
										),
									)
								}
								onKeyDown={(event) => {
									if (event.key !== "Enter") return;
									// Enter goes on to the next one, rather than saving halfway.
									event.preventDefault();
									if (m.text.trim()) add();
								}}
								autoFocus={m.id === added}
								required={!m.isNew}
								maxLength={200}
								autoComplete="off"
							/>
							<Grip
								name="milestone"
								list={between}
								at={i}
								onChange={setBetween}
								className="-mr-2"
							/>
							<button
								type="button"
								aria-label={`Remove milestone ${i + 1}`}
								onClick={() => setBetween(between.filter((o) => o !== m))}
								className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground"
							>
								<XIcon className="size-4.5" />
							</button>
						</div>
					</Stop>
				))}
				<li className="relative pb-5 pl-10.5">
					{line}
					<Button variant="outline" size="sm" disabled={isFull} onClick={add}>
						Add a milestone
					</Button>
				</li>
				<Stop
					isFilled={!isOpen}
					isLast
					icon={isOpen ? <InfinityIcon /> : <FlagIcon />}
				>
					<Cards
						legend="How it ends"
						name="goal-end"
						value={isOpen ? "open" : "finish"}
						onChange={(value) => setIsOpen(value === "open")}
						options={[
							{ value: "finish", label: "At a finish line" },
							{ value: "open", label: "It’s open-ended" },
						]}
					/>
					<label htmlFor="goal-end" className="mt-3.5 block pb-1.5">
						{isOpen ? "Where you’re heading" : "Finish line"}
					</label>
					<Input
						id="goal-end"
						value={end}
						onChange={(event) => setEnd(event.target.value)}
						required
						maxLength={200}
						autoComplete="off"
					/>
				</Stop>
			</ol>
			{!isOpen && (
				<DateField
					label="Aim for a date, if you want one"
					value={aimFor}
					onChange={setAimFor}
					today={today}
					min={today}
					empty="No date"
				/>
			)}
			<Button type="submit">{goal ? "Save" : "Add goal"}</Button>
			{goal && (
				<Button
					variant="link"
					className="justify-self-start"
					onClick={onRemove}
				>
					Remove this goal
				</Button>
			)}
		</form>
	);
}
