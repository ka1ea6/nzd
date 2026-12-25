"use client";

import {
	addDays,
	challengeDays,
	type Day,
	daysBetween,
	type Kind,
	MAX_DURATION,
} from "@nzd/db/rules";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { CheckIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DateField } from "@/components/date-field";
import {
	Cards,
	ColorField,
	HowOften,
	Pills,
	selectClass,
} from "@/components/fields";
import { kinds } from "@/components/habit-form";
import { HabitControl } from "@/components/habit-row";
import { People } from "@/components/people";
import { NewPost } from "@/components/posts";
import { Ask, AskButton, Sheet } from "@/components/reveal";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { HEX, paint, tint } from "@/lib/colors";
import { useDates } from "@/lib/dates";
import { describeWhen, isCounted } from "@/lib/describe";
import { useTRPC } from "@/lib/trpc/client";
import type { Challenges, Habit } from "@/lib/types";
import { showError, useTrack } from "@/lib/use-track";

const LENGTHS = ["7", "14", "30", "90", "Other"] as const;

function ChallengeForm({ today }: { today: Day }) {
	const dates = useDates();
	const trpc = useTRPC();
	const router = useRouter();
	const [name, setName] = useState("");
	const [about, setAbout] = useState("");
	const [kind, setKind] = useState<Kind>("keep");
	const [period, setPeriod] = useState<"day" | "week">("day");
	const [times, setTimes] = useState("1");
	const [startsOn, setStartsOn] = useState(today);
	const [length, setLength] = useState<(typeof LENGTHS)[number]>("30");
	const [other, setOther] = useState("60");
	const [who, setWho] = useState<"anyone" | "invited">("anyone");
	const [color, setColor] = useState("green");
	const create = useMutation(
		trpc.challenges.create.mutationOptions({
			onSuccess: ({ id }) => router.push(`/challenges/${id}`),
			onError: showError,
		}),
	);

	const days = Math.trunc(Number(length === "Other" ? other : length));
	const endsOn =
		startsOn && days >= 1 && days <= MAX_DURATION
			? addDays(startsOn, days - 1)
			: null;

	return (
		<form
			className="grid gap-5"
			onSubmit={(event) => {
				event.preventDefault();
				if (!endsOn) return;
				create.mutate({
					name,
					about,
					color,
					kind,
					target: kind === "stop" ? 0 : Math.trunc(Number(times)),
					period: kind === "stop" ? "day" : period,
					startsOn,
					endsOn,
					open: who === "anyone",
				});
			}}
		>
			<div className="grid gap-1.5">
				<label htmlFor="challenge-name">Name</label>
				<Input
					id="challenge-name"
					value={name}
					onChange={(event) => setName(event.target.value)}
					required
					maxLength={60}
					autoComplete="off"
				/>
			</div>
			<Cards
				legend="Everyone has to"
				name="kind"
				value={kind}
				onChange={setKind}
				options={kinds}
			/>
			{kind === "keep" && (
				<HowOften
					kind={kind}
					period={period}
					times={times}
					onChange={(p, n) => {
						setPeriod(p);
						setTimes(n);
					}}
					periods={["day", "week"]}
					unit={period === "week" ? "day" : "time"}
				/>
			)}
			<fieldset>
				<legend className="mb-1.5">How many days it lasts</legend>
				<Pills
					name="length"
					value={length}
					onChange={setLength}
					options={LENGTHS}
				/>
				{length === "Other" && (
					<Input
						type="number"
						aria-label="Number of days"
						className="mt-2.5"
						value={other}
						onChange={(event) => setOther(event.target.value)}
						required
						min={1}
						max={MAX_DURATION}
					/>
				)}
			</fieldset>
			<div className="grid gap-1.5">
				<DateField
					label="First day"
					value={startsOn}
					onChange={setStartsOn}
					today={today}
					min={today}
					max={addDays(today, 365)}
				/>
				{endsOn && (
					<p role="status" className="text-muted-foreground text-sm">
						The last day is {dates.longDay(endsOn)}
						{dates.year(endsOn) !== dates.year(today) &&
							` ${dates.year(endsOn)}`}
						.
					</p>
				)}
			</div>
			<Cards
				legend="Who can join"
				name="who"
				value={who}
				onChange={setWho}
				options={[
					{
						value: "anyone",
						label: "Anyone",
						color: HEX.blue,
					},
					{
						value: "invited",
						label: "People I invite",
						color: HEX.pink,
					},
				]}
			/>
			<ColorField color={color} onChange={setColor} />
			<div className="grid gap-1.5">
				<label htmlFor="challenge-about">
					Anything else to know? (optional)
				</label>
				<Input
					id="challenge-about"
					value={about}
					onChange={(event) => setAbout(event.target.value)}
					maxLength={300}
					autoComplete="off"
				/>
			</div>
			<Button type="submit" disabled={create.isPending || create.isSuccess}>
				Start the challenge
			</Button>
		</form>
	);
}

export function NewChallenge({ today }: { today: Day }) {
	const [open, setOpen] = useState(false);
	return (
		<>
			<Button onClick={() => setOpen(true)}>Start a challenge</Button>
			<Sheet open={open} onOpenChange={setOpen} title="Start a challenge">
				<ChallengeForm today={today} />
			</Sheet>
		</>
	);
}

/** Every change on a challenge's page reloads it. */
function useChange() {
	const router = useRouter();
	return { onSuccess: () => router.refresh(), onError: showError };
}

/** Joins with a new habit, or one of yours that fits. */
export function JoinForm({
	id,
	name,
	today,
	habits,
}: {
	id: string;
	name: string;
	today: Day;
	habits: { id: string; name: string }[];
}) {
	const trpc = useTRPC();
	const join = useMutation(trpc.challenges.join.mutationOptions(useChange()));
	const same = habits.find((h) => h.name.toLowerCase() === name.toLowerCase());
	const [habitId, setHabitId] = useState(same?.id ?? "");
	return (
		<form
			className="grid max-w-md gap-4"
			onSubmit={(event) => {
				event.preventDefault();
				join.mutate({ id, today, habitId: habitId || null });
			}}
		>
			{habits.length > 0 && (
				<div className="grid gap-1.5">
					<label htmlFor="join-habit">Track it with</label>
					<select
						id="join-habit"
						className={selectClass}
						value={habitId}
						onChange={(event) => setHabitId(event.target.value)}
					>
						<option value="">A new habit</option>
						{habits.map((h) => (
							<option key={h.id} value={h.id}>
								{h.name}
							</option>
						))}
					</select>
				</div>
			)}
			<Button type="submit" className="w-fit" disabled={join.isPending}>
				Join
			</Button>
		</form>
	);
}

/** Says you did it today, or slipped. It goes on the habit you track the challenge with. */
export function LogChallenge({
	id,
	open,
	habitId,
	name,
	today,
}: {
	id: string;
	open: boolean;
	habitId: string;
	name: string;
	today: Day;
}) {
	const trpc = useTRPC();
	const router = useRouter();
	const { data } = useSuspenseQuery(trpc.tracked.queryOptions());
	const { mark } = useTrack();
	const habit = data.habits.find((h) => h.id === habitId);
	const count = habit?.entries[today] ?? 0;
	// The leaderboard comes from the server, so it follows once the tick is saved.
	const onSuccess = () => router.refresh();
	const tick = (next: number) =>
		mark.mutate({ id: habitId, day: today, count: next }, { onSuccess });
	if (!habit) return null;
	const isStop = habit.kind === "stop";
	return (
		<div className="mt-7">
			{isStop || isCounted(habit) ? (
				<div className="flex max-w-xs items-center justify-between gap-4 font-semibold text-lg">
					{isStop ? (count ? "Logged today" : "Clean so far today") : "Today"}
					<HabitControl
						habit={habit}
						day={today}
						name={name}
						onSaved={onSuccess}
					/>
				</div>
			) : (
				<div className="flex min-h-11 items-center gap-4">
					{count > 0 ? (
						<>
							<span className="flex items-center gap-2 font-semibold text-lg">
								<CheckIcon className="size-5 stroke-3" />
								Done today
							</span>
							<Button variant="link" onClick={() => tick(0)}>
								Undo
							</Button>
						</>
					) : (
						<Button onClick={() => tick(1)}>I did it today</Button>
					)}
				</div>
			)}
			{habit.name !== name && (
				<p className="wrap-anywhere mt-3 text-sm">
					It goes on your habit {habit.name}.
				</p>
			)}
			{(isStop || count > 0) && (
				<div className="mt-4">
					<NewPost id={id} open={open} today={today} />
				</div>
			)}
		</div>
	);
}

/** The home page's challenges: yours to tick, and the ones you're asked to join. */
export function MyChallenges({
	challenges,
	habits,
	today,
}: {
	challenges: Challenges;
	habits: Habit[];
	today: Day;
}) {
	const dates = useDates();
	return (
		<section className="mt-10">
			<div className="mb-4 flex items-center justify-between gap-4">
				<h2>Challenges</h2>
				<Link
					href="/app/challenges"
					className={buttonVariants({ variant: "outline", size: "sm" })}
				>
					See all
				</Link>
			</div>
			{!challenges.length && (
				<p className="text-muted-foreground">You’re not in one yet.</p>
			)}
			<ul className="grid gap-2.5 md:grid-cols-2">
				{challenges.map((c) => {
					const habit = habits.find((h) => h.id === c.habitId);
					const started = c.startsOn <= today;
					const text =
						habit && started
							? `Day ${daysBetween(c.startsOn, today) + 1} of ${daysBetween(c.startsOn, c.endsOn) + 1}, ${challengeDays(c, habit, today).length} ${c.kind === "stop" ? "clean" : "done"}`
							: c.joined
								? describeWhen(c, today, dates)
								: c.isMine
									? "You haven’t joined yet"
									: `${c.creator} invited you`;
					return (
						<li key={c.id} className="tile py-3!" style={tint(paint(c.color))}>
							<div className="flex items-center justify-between gap-4">
								<Link
									href={`/challenges/${c.id}`}
									className="min-w-0 flex-1 no-underline"
								>
									<span className="wrap-anywhere block font-semibold text-lg leading-tight">
										{c.name}
									</span>
									<span className="mt-0.5 block text-sm">{text}</span>
								</Link>
								{habit && started && (
									<HabitControl habit={habit} day={today} name={c.name} />
								)}
							</div>
							{started && c.kind === "keep" && habit?.entries[today] && (
								<div className="mt-2.5 mb-1">
									<NewPost id={c.id} open={c.open} today={today} size="sm" />
								</div>
							)}
						</li>
					);
				})}
			</ul>
		</section>
	);
}

export function LeaveChallenge({ id }: { id: string }) {
	const trpc = useTRPC();
	const router = useRouter();
	const leave = useMutation(
		trpc.challenges.leave.mutationOptions({
			// An invite goes with it, so the page may not be theirs to see any more.
			onSuccess: () => router.push("/app/challenges"),
			onError: showError,
		}),
	);
	return (
		<AskButton
			label="Leave this challenge"
			title="Leave this challenge?"
			action="Leave"
			disabled={leave.isPending}
			onConfirm={() => leave.mutate({ id })}
		>
			Your habit stays, but your notes and pictures here are deleted.
		</AskButton>
	);
}

/** Picks someone from a list, then asks. */
function TakeOut({
	members,
	disabled,
	onTakeOut,
}: {
	members: string[];
	disabled: boolean;
	onTakeOut: (username: string) => void;
}) {
	const [open, setOpen] = useState(false);
	const [who, setWho] = useState<string>();
	return (
		<>
			<Button
				variant="link"
				disabled={disabled}
				onClick={() => {
					setWho(undefined);
					setOpen(true);
				}}
			>
				Take someone out
			</Button>
			<Sheet
				open={open}
				onOpenChange={setOpen}
				title={who ? `Take ${who} out?` : "Take someone out"}
			>
				{who ? (
					<Ask
						action="Take out"
						onCancel={() => setWho(undefined)}
						onConfirm={() => {
							setOpen(false);
							onTakeOut(who);
						}}
					>
						They keep their habit, but their notes and pictures here are
						deleted.
					</Ask>
				) : (
					<ul className="grid gap-2">
						{members.map((name) => (
							<li key={name}>
								<button
									type="button"
									onClick={() => setWho(name)}
									className="flex min-h-12 w-full items-center justify-between gap-4 rounded-lg bg-(--control) px-4 text-left font-semibold"
								>
									<span className="wrap-anywhere">{name}</span>
									<ChevronRightIcon className="size-5 shrink-0" />
								</button>
							</li>
						))}
					</ul>
				)}
			</Sheet>
		</>
	);
}

/** For the person who made it: who's asked, who's in, and ending it. */
export function ManageChallenge({
	id,
	over,
	invited,
	members,
}: {
	id: string;
	over: boolean;
	invited: string[];
	/** Everyone in it but you. */
	members: string[];
}) {
	const trpc = useTRPC();
	const router = useRouter();
	const change = useChange();
	const invite = useMutation(trpc.challenges.invite.mutationOptions(change));
	const drop = useMutation(
		trpc.challenges.removePerson.mutationOptions(change),
	);
	const remove = useMutation(
		trpc.challenges.remove.mutationOptions({
			onSuccess: () => router.push("/app/challenges"),
			onError: showError,
		}),
	);
	return (
		<section aria-label="Manage" className="mt-12 grid max-w-md gap-6">
			{!over && (
				<div>
					<h2 className="mb-4">Invite people</h2>
					<People
						label="It shows up under their challenges"
						action="Invite"
						names={invited}
						pending={invite.isPending || drop.isPending}
						onAdd={(username, then) => invite.mutate({ id, username }, then)}
						onRemove={(username) => drop.mutate({ id, username })}
					/>
				</div>
			)}
			<div className="flex flex-wrap items-center gap-x-6 gap-y-3">
				{members.length > 0 && (
					<TakeOut
						members={members}
						disabled={drop.isPending}
						onTakeOut={(username) => drop.mutate({ id, username })}
					/>
				)}
				<AskButton
					label="Delete this challenge"
					title="Delete this challenge?"
					action="Delete"
					disabled={remove.isPending}
					onConfirm={() => remove.mutate({ id })}
				>
					It goes for everyone, with its notes and pictures. Their habits stay.
				</AskButton>
			</div>
		</section>
	);
}
