"use client";

import {
	addDays,
	challengeDays,
	type Day,
	daysBetween,
	type Kind,
	MAX_DURATION,
} from "@nzd/db/rules";
import {
	useMutation,
	useQuery,
	useQueryClient,
	useSuspenseQuery,
} from "@tanstack/react-query";
import {
	BellIcon,
	BellOffIcon,
	CheckIcon,
	ChevronRightIcon,
	FlagIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { DateField } from "@/components/date-field";
import {
	Cards,
	ColorField,
	HowOften,
	Pills,
	selectClass,
} from "@/components/fields";
import { kinds } from "@/components/habit-form";
import { Circle, HabitControl, HabitFlame } from "@/components/habit-row";
import { People } from "@/components/people";
import { NewPost } from "@/components/posts";
import { Ask, AskButton, Sheet } from "@/components/reveal";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { HEX, paint, tint } from "@/lib/colors";
import { useDates } from "@/lib/dates";
import {
	describeChallenge,
	describeWhen,
	fits,
	isCounted,
	people,
} from "@/lib/describe";
import { LIST_STALE, plural } from "@/lib/format";
import { useTRPC } from "@/lib/trpc/client";
import type { Challenge, Challenges, Habit } from "@/lib/types";
import { usePush } from "@/lib/use-push";
import { showError, useTrack, useTracked } from "@/lib/use-track";
import { cn } from "@/lib/utils";

const LENGTHS = ["7", "14", "30", "90", "Other"] as const;

/** Loads the lists of challenges again, so they're right before they're next on screen. */
function useReloadLists() {
	const trpc = useTRPC();
	const queryClient = useQueryClient();
	return () =>
		queryClient.invalidateQueries({
			queryKey: trpc.challenges.list.queryKey(),
			refetchType: "all",
		});
}

function ChallengeForm({ today }: { today: Day }) {
	const dates = useDates();
	const trpc = useTRPC();
	const router = useRouter();
	const reloadLists = useReloadLists();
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
			onSuccess: ({ id }) => {
				void reloadLists();
				router.push(`/challenges/${id}`);
			},
			onError: showError,
		}),
	);
	const { data } = useQuery(trpc.tracked.queryOptions());
	const asked = {
		kind,
		target: kind === "stop" ? 0 : Math.trunc(Number(times)),
		period: kind === "stop" ? "day" : period,
	} as const;
	const { habitId, field } = useTrackWith(
		name,
		data?.habits.filter((h) => fits(h, asked)) ?? [],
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
					...asked,
					startsOn,
					endsOn,
					open: who === "anyone",
					habitId,
					today,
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
			<div className="grid gap-1.5">
				<label htmlFor="challenge-about">Goal (optional)</label>
				<Input
					id="challenge-about"
					value={about}
					onChange={(event) => setAbout(event.target.value)}
					placeholder="20 pages a day, any book you like"
					maxLength={300}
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
			{field}
			<ColorField color={color} onChange={setColor} />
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

/** A habit to track a challenge with, unless it's a new one: the one picked, or one of the same name. */
function useTrackWith(name: string, habits: { id: string; name: string }[]) {
	const [picked, setPicked] = useState<string>();
	const same = habits.find(
		(h) => h.name.toLowerCase() === name.trim().toLowerCase(),
	);
	const habitId =
		picked === "" || habits.some((h) => h.id === picked) ? picked : same?.id;
	const field = habits.length > 0 && (
		<div className="grid gap-1.5">
			<label htmlFor="track-with">Track it with</label>
			<select
				id="track-with"
				className={selectClass}
				value={habitId ?? ""}
				onChange={(event) => setPicked(event.target.value)}
			>
				<option value="">A new habit</option>
				{habits.map((h) => (
					<option key={h.id} value={h.id}>
						{h.name}
					</option>
				))}
			</select>
		</div>
	);
	return { habitId: habitId || null, field };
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
	const { habitId, field } = useTrackWith(name, habits);
	return (
		<form
			className="grid max-w-md gap-4"
			onSubmit={(event) => {
				event.preventDefault();
				join.mutate({ id, today, habitId });
			}}
		>
			{field}
			<Button type="submit" className="w-fit" disabled={join.isPending}>
				Join
			</Button>
		</form>
	);
}

/** The habit it's tracked with, and a way to swap it for another. */
export function LinkedHabit({
	id,
	habitId,
	habits,
	today,
	over,
}: {
	id: string;
	habitId: string;
	/** The ones that fit, in their areas' colours, with how many days each would score so far. */
	habits: { id: string; name: string; color: string; days: number }[];
	today: Day;
	over: boolean;
}) {
	const trpc = useTRPC();
	const router = useRouter();
	const [choosing, setChoosing] = useState(false);
	const link = useMutation(
		trpc.challenges.trackWith.mutationOptions({
			onSuccess: () => {
				setChoosing(false);
				router.refresh();
			},
			onError: showError,
		}),
	);
	const linked = habits.find((h) => h.id === habitId);
	if (!linked) return null;
	const soFar = (days: number) => `${plural(days, "day")} so far`;
	return (
		<section aria-labelledby="linked-habit" className="mt-4">
			<div className="flex min-h-9 items-center justify-between gap-4">
				<h3 id="linked-habit" className="text-lg">
					{choosing ? "Pick a habit" : "Linked habit"}
				</h3>
				{!over && habits.length > 1 && (
					<Button
						variant="outline"
						size="sm"
						onClick={() => setChoosing(!choosing)}
					>
						{choosing ? "Cancel" : "Change"}
					</Button>
				)}
			</div>
			<p className="mt-1 text-muted-foreground text-sm">
				{choosing
					? "Your score becomes the days on the one you pick."
					: "One tick counts for both."}
			</p>
			{choosing ? (
				<ul className="mt-3 grid gap-2.5">
					{habits.map(({ id: next, name, color, days }) => (
						<li key={next}>
							<button
								type="button"
								aria-pressed={next === habitId}
								disabled={link.isPending}
								onClick={() =>
									next === habitId
										? setChoosing(false)
										: link.mutate({ id, habitId: next, today })
								}
								className={cn(
									"flex min-h-16 w-full items-center justify-between gap-4 rounded-xl px-4 py-2 text-left leading-tight disabled:opacity-60",
									next === habitId && "ring-2 ring-foreground ring-offset-2",
								)}
								style={{ background: color }}
							>
								<span className="min-w-0">
									<b className="wrap-anywhere block font-semibold">{name}</b>
									<span className="mt-0.5 block text-sm">{soFar(days)}</span>
								</span>
								{next === habitId && (
									<Circle filled>
										<CheckIcon />
									</Circle>
								)}
							</button>
						</li>
					))}
				</ul>
			) : (
				<Link
					// So its way back is here, not its area.
					href={`/app/habit/${habitId}?challenge=${id}`}
					className="mt-3 flex min-h-16 items-center justify-between gap-4 rounded-xl px-4 py-2 leading-tight no-underline"
					style={{ background: linked.color }}
				>
					<span className="min-w-0">
						<b className="wrap-anywhere block font-semibold">{linked.name}</b>
						<span className="mt-0.5 block text-sm">{soFar(linked.days)}</span>
					</span>
					<ChevronRightIcon className="size-5 shrink-0" />
				</Link>
			)}
		</section>
	);
}

/**
 * Whether you hear about this one. Muting is for all your devices. If none of them shows news of
 * challenges yet, turning it on starts with this one.
 */
export function ChallengeBell({ id, muted }: { id: string; muted: boolean }) {
	const trpc = useTRPC();
	const router = useRouter();
	const { publicKey, devices, subscribe, refetch } = usePush();
	const [busy, setBusy] = useState(false);
	const mute = useMutation(
		trpc.challenges.mute.mutationOptions({ onError: showError }),
	);
	const turnOn = useMutation(
		trpc.reminders.challengesOn.mutationOptions({ onError: showError }),
	);
	if (!publicKey) return null;
	const reachable = devices.some((d) => d.challenges);
	const isOn = reachable && !muted;

	async function toggle() {
		if (!reachable) {
			let device: Awaited<ReturnType<typeof subscribe>>;
			try {
				device = await subscribe();
			} catch (error) {
				toast.error(
					error instanceof Error
						? error.message
						: "That didn’t work. Try again.",
				);
				return;
			}
			await turnOn.mutateAsync({ device });
			await refetch();
		}
		if (isOn || muted) await mute.mutateAsync({ id, muted: isOn });
		toast(isOn ? "Muted" : "You’ll get this challenge’s notifications");
		router.refresh();
	}

	const label = isOn ? "Mute" : "Turn on notifications";
	return (
		<Button
			variant="outline"
			className="size-11 rounded-full px-0"
			aria-label={label}
			title={label}
			disabled={busy}
			onClick={() => {
				setBusy(true);
				toggle()
					.catch(() => {}) // already said
					.finally(() => setBusy(false));
			}}
		>
			{isOn ? (
				<BellIcon className="size-5" />
			) : (
				<BellOffIcon className="size-5" />
			)}
		</Button>
	);
}

/** What it's about, out of the way until it's asked for. */
export function AboutChallenge({ children }: { children: React.ReactNode }) {
	const [open, setOpen] = useState(false);
	return (
		<>
			<Button
				variant="outline"
				className="rounded-full px-4"
				onClick={() => setOpen(true)}
			>
				Details
			</Button>
			<Sheet open={open} onOpenChange={setOpen} title="About this challenge">
				{children}
			</Sheet>
		</>
	);
}

/** Every day of a challenge as a card to stamp, up to the flag at the end. */
function StampCard({
	challenge,
	habit,
	today,
}: {
	challenge: Challenge;
	habit: Habit;
	today: Day;
}) {
	const { startsOn, endsOn, kind } = challenge;
	const length = daysBetween(startsOn, endsOn) + 1;
	// Any longer and the stamps are specks. The leaderboard's bar still shows it.
	if (length > 100) return null;
	const done = new Set(challengeDays(challenge, habit, today));
	const isBig = length <= 31;
	const columns =
		length <= 14 || (isBig && length % 7 === 0) ? 7 : isBig ? 10 : 15;
	return (
		<ol
			aria-label={`${plural(done.size, "day")} ${kind === "stop" ? "clean" : "done"} of ${length}`}
			className={cn(
				"grid md:col-start-2 md:row-span-2 md:row-start-1",
				isBig ? "gap-1.5" : "gap-1",
			)}
			style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
		>
			{Array.from({ length }, (_, i) => {
				const day = addDays(startsOn, i);
				const isDone = done.has(day);
				return (
					<li
						key={day}
						aria-hidden="true"
						className={cn(
							"grid aspect-square place-items-center rounded-full transition-colors duration-300 motion-reduce:transition-none [&_svg]:size-1/2",
							isDone
								? "bg-foreground text-white"
								: day < today
									? "bg-foreground/12"
									: "bg-white/50",
							day === today && !isDone && "bg-white ring-2 ring-foreground",
						)}
					>
						{i === length - 1 ? (
							<FlagIcon className="fill-current" />
						) : (
							isDone && isBig && <CheckIcon className="stroke-3" />
						)}
					</li>
				);
			})}
		</ol>
	);
}

/**
 * How it's going, and a way to say you did it today, or slipped. It goes on the habit you track the
 * challenge with.
 */
export function LogChallenge({
	challenge,
	today,
}: {
	challenge: Challenge;
	today: Day;
}) {
	const { habitId, name, endsOn, total } = challenge;
	const router = useRouter();
	const data = useTracked();
	const { mark } = useTrack();
	const habit = data.habits.find((h) => h.id === habitId);
	if (!habit) return null;
	const count = habit.entries[today] ?? 0;
	// The leaderboard comes from the server, so it follows once the tick is saved.
	const onSuccess = () => router.refresh();
	const isStop = habit.kind === "stop";
	return (
		<>
			<StampCard challenge={challenge} habit={habit} today={today} />
			{today <= endsOn &&
				(isStop || isCounted(habit) ? (
					<div className="flex min-h-16 items-center justify-between gap-3 self-end rounded-xl bg-white/60 px-4 font-semibold text-lg leading-tight">
						{isStop ? (count ? "Logged today" : "Clean so far today") : "Today"}
						<HabitControl
							habit={habit}
							day={today}
							name={name}
							onSaved={onSuccess}
						/>
					</div>
				) : (
					<div
						className={cn(
							"flex min-h-16 items-center gap-3.5 self-end rounded-xl",
							count > 0 && "bg-white/60 px-4 py-2",
						)}
					>
						<div aria-live="polite" className="contents">
							{count > 0 && (
								<>
									<Circle filled>
										<CheckIcon />
									</Circle>
									<p className="flex-1 leading-tight">
										<b className="block font-semibold text-lg">
											You did it today
										</b>
										<span className="text-sm">
											{challengeDays(challenge, habit, today).length} of{" "}
											{plural(total, "day")} so far
										</span>
									</p>
								</>
							)}
						</div>
						{/* One button for both, so it keeps the focus. */}
						<Button
							variant={count ? "outline" : "default"}
							size={count ? "sm" : "default"}
							className={count ? "" : "h-16 w-full rounded-xl text-lg"}
							onClick={() =>
								mark.mutate(
									{ id: habit.id, day: today, count: count ? 0 : 1 },
									{ onSuccess },
								)
							}
						>
							{count ? "Undo" : "I did it today"}
						</Button>
					</div>
				))}
		</>
	);
}

/** Everything there is to join, by how much it's yours. */
export function ChallengeList({ today }: { today: Day }) {
	const trpc = useTRPC();
	const { data: all } = useSuspenseQuery({
		...trpc.challenges.list.queryOptions({ today }),
		staleTime: LIST_STALE,
	});
	const live = all.filter((c) => c.endsOn >= today);
	const yours = live.filter((c) => c.joined || c.isMine);
	const invited = live.filter((c) => c.invited && !yours.includes(c));
	const groups: [string, Challenges][] = [
		["You’re invited", invited],
		["Yours", yours],
		[
			"Open to everyone",
			live.filter((c) => !yours.includes(c) && !invited.includes(c)),
		],
		["Finished", all.filter((c) => c.endsOn < today)],
	];
	return (
		<>
			{groups.map(
				([title, some]) =>
					some.length > 0 && (
						<section key={title} className="mt-10">
							<h2 className="mb-4">{title}</h2>
							<ul className="grid gap-3 sm:grid-cols-2 md:gap-4">
								{some.map((c) => (
									<ChallengeCard key={c.id} challenge={c} today={today} />
								))}
							</ul>
						</section>
					),
			)}
			{!all.length && (
				<p className="mt-10 text-lg">
					None yet. Start the first one, then invite people by username or open
					it to everyone.
				</p>
			)}
		</>
	);
}

function ChallengeCard({
	challenge: c,
	today,
}: {
	challenge: Challenges[number];
	today: Day;
}) {
	const dates = useDates();
	return (
		<li>
			<Link
				href={`/challenges/${c.id}`}
				className="tile block h-full no-underline"
				style={{ background: paint(c.color) }}
			>
				<h3 className="wrap-anywhere text-2xl">{c.name}</h3>
				<p className="mt-2">{describeChallenge(c)}</p>
				<p className="mt-6 text-sm">
					<span className="font-semibold">{describeWhen(c, today, dates)}</span>
					<br />
					{people(c.people)} in, started by {c.isMine ? "you" : c.creator}
				</p>
			</Link>
		</li>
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
									<>
										<HabitFlame habit={habit} day={today} />
										<HabitControl habit={habit} day={today} name={c.name} />
									</>
								)}
							</div>
							{started && c.kind === "keep" && habit?.entries[today] && (
								<div className="mt-2.5 mb-1">
									<NewPost id={c.id} open={c.open} today={today} />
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
	const reloadLists = useReloadLists();
	const leave = useMutation(
		trpc.challenges.leave.mutationOptions({
			// An invite goes with it, so the page may not be theirs to see any more.
			onSuccess: async () => {
				await reloadLists();
				router.push("/app/challenges");
			},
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
	const reloadLists = useReloadLists();
	const invite = useMutation(trpc.challenges.invite.mutationOptions(change));
	const drop = useMutation(
		trpc.challenges.removePerson.mutationOptions(change),
	);
	const remove = useMutation(
		trpc.challenges.remove.mutationOptions({
			onSuccess: async () => {
				await reloadLists();
				router.push("/app/challenges");
			},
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
