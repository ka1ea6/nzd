"use client";

import {
	addDays,
	type Day,
	type Kind,
	MAX_DURATION,
	MAX_TARGET,
} from "@nzd/db/rules";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Cards, ColorField, Pills, selectClass } from "@/components/fields";
import { kinds } from "@/components/habit-form";
import { People } from "@/components/people";
import { Sheet } from "@/components/reveal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDates } from "@/lib/dates";
import { useTRPC } from "@/lib/trpc/client";
import { showError } from "@/lib/use-track";

const LENGTHS = ["7", "14", "30", "90", "Other"] as const;

function ChallengeForm({ today }: { today: Day }) {
	const dates = useDates();
	const trpc = useTRPC();
	const router = useRouter();
	const [name, setName] = useState("");
	const [about, setAbout] = useState("");
	const [kind, setKind] = useState<Kind>("keep");
	const [often, setOften] = useState<"simple" | "day" | "week">("simple");
	const [times, setTimes] = useState("3");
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
	const simple = kind === "stop" || often === "simple";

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
					target: kind === "stop" ? 0 : simple ? 1 : Math.trunc(Number(times)),
					period: simple ? "day" : often,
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
				<fieldset>
					<legend className="mb-1.5">How often</legend>
					<div className="flex gap-2.5">
						{!simple && (
							<Input
								type="number"
								aria-label="How many times"
								className="w-24"
								value={times}
								onChange={(event) => setTimes(event.target.value)}
								required
								min={1}
								max={MAX_TARGET[often === "week" ? "week" : "day"]}
							/>
						)}
						<select
							aria-label="How often"
							className={selectClass}
							value={often}
							onChange={(event) => setOften(event.target.value as typeof often)}
						>
							<option value="simple">Every day</option>
							<option value="day">times a day</option>
							<option value="week">days a week</option>
						</select>
					</div>
				</fieldset>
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
				<label htmlFor="challenge-start">First day</label>
				<Input
					id="challenge-start"
					type="date"
					value={startsOn}
					onChange={(event) => setStartsOn(event.target.value)}
					required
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
						hint: "It’s public, names and scores too",
					},
					{
						value: "invited",
						label: "People I invite",
						hint: "Nobody else can see it",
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
		<Button
			variant="link"
			disabled={leave.isPending}
			onClick={() =>
				window.confirm("Leave this challenge? Your habit stays.") &&
				leave.mutate({ id })
			}
		>
			Leave this challenge
		</Button>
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
					<select
						aria-label="Take someone out"
						className={selectClass}
						value=""
						disabled={drop.isPending}
						onChange={({ target: { value: username } }) =>
							window.confirm(`Take ${username} out? They keep their habit.`) &&
							drop.mutate({ id, username })
						}
					>
						<option value="">Take someone out</option>
						{members.map((name) => (
							<option key={name}>{name}</option>
						))}
					</select>
				)}
				<Button
					variant="link"
					disabled={remove.isPending}
					onClick={() =>
						window.confirm(
							"Delete this challenge for everyone? Their habits stay.",
						) && remove.mutate({ id })
					}
				>
					Delete this challenge
				</Button>
			</div>
		</section>
	);
}
