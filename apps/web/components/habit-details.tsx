"use client";

import { addDays, countBetween, type Day, habitRecord } from "@nzd/db/rules";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Back } from "@/components/back";
import { Year } from "@/components/calendar";
import { HabitForm } from "@/components/habit-form";
import { Details } from "@/components/habit-row";
import { PauseForm } from "@/components/pause-form";
import { RemoveHabit } from "@/components/remove-habit";
import { Sheet } from "@/components/reveal";
import { ShareForm } from "@/components/share";
import { Button } from "@/components/ui/button";
import { newId } from "@/lib/changes";
import { areaHex, tint } from "@/lib/colors";
import { useDates } from "@/lib/dates";
import {
	capital,
	describeDue,
	describePause,
	describeRecord,
	describeSchedule,
	describeStreak,
	habitMark,
	habitStart,
	isCounted,
	times,
} from "@/lib/describe";
import { areaHref, type Dates, duration, plural, signed } from "@/lib/format";
import { useLocalDay } from "@/lib/use-local-day";
import { useTrack, useTracked } from "@/lib/use-track";

const span = ({ shortDay, range }: Dates, from: Day, until: Day | null) =>
	until === from
		? shortDay(from)
		: range(shortDay(from), until ? shortDay(until) : undefined);

/** One habit's streak, history and settings. */
export function HabitDetails({
	id,
	created,
	today,
	challenge,
}: {
	id: string;
	created: Day;
	today: Day;
	/** The one it was opened from, to go back to. */
	challenge?: { id: string; name: string } | null;
}) {
	useLocalDay(today);
	const dates = useDates();
	const router = useRouter();
	const data = useTracked();
	const { addHabit, resumeHabit, removePause } = useTrack();
	const [panel, setPanel] = useState<"edit" | "pause" | "share" | "remove">(
		"edit",
	);
	const [open, setOpen] = useState(false);
	const [year, setYear] = useState(dates.year(today));
	const close = () => setOpen(false);
	const show = (next: typeof panel) => {
		setPanel(next);
		setOpen(true);
	};

	const habit = data.habits.find((h) => h.id === id);
	// Deleted, here or on another device.
	const isGone = !habit;
	useEffect(() => {
		if (isGone) router.replace("/app");
	}, [isGone, router]);
	if (!habit) return null;
	const { kind, target, period, weight, entries, notes, minutes, pauses } =
		habit;
	const isStop = kind === "stop";
	const area = data.areas.find((a) => a.id === habit.areaId);
	const hex = areaHex(area);
	const start = habitStart(habit, created);
	const paused = describePause(habit, today, dates);
	const left = habit.archived ? null : describeDue(habit, today, dates);
	// Every slip, or only the days that have a note.
	const noted = Object.keys(entries)
		.filter((d) => isStop || notes[d])
		.sort()
		.reverse();

	const monthAgo = addDays(today, -29);
	const recent = countBetween(entries, monthAgo, today);
	const earlier = countBetween(
		entries,
		addDays(today, -59),
		addDays(today, -30),
	);

	// How long it took, on the days they said.
	const spent = countBetween(minutes, start, today);
	const lately = countBetween(minutes, monthAgo, today);

	return (
		<>
			{challenge ? (
				<Back href={`/challenges/${challenge.id}`}>{challenge.name}</Back>
			) : (
				<Back href={areaHref(habit.areaId)}>
					{area?.name ?? "Everything else"}
				</Back>
			)}
			<section
				aria-label="Streak"
				className="tile mt-5 sm:p-8!"
				style={tint(hex)}
			>
				<h1 className="wrap-anywhere">{habit.name}</h1>
				<p className="mt-2 text-lg">
					{area && `${area.name}, `}
					{area ? describeSchedule(habit) : capital(describeSchedule(habit))}
					{isStop
						? `, ${signed(-weight)} on a day you ${target === 0 ? "slip" : "log one"}`
						: `, ${signed(weight)} on a day you do it`}
					{habit.archived && ", archived"}
				</p>
				<h2 className="mt-9 text-3xl!">{describeStreak(habit, today)}</h2>
				<p className="mt-2 text-lg">
					{describeRecord(habit, habitRecord(habit, created, today))}
					{paused && ` ${paused}.`}
					{left && ` ${left.text}.`}
				</p>
				{spent > 0 && (
					<p className="text-lg">
						<b>{duration(spent)}</b> in all
						{lately > 0 &&
							lately < spent &&
							`, ${duration(lately)} in the last 30 days`}
						.
					</p>
				)}
				{isStop && (
					<p className="text-lg">
						{target === 0
							? `${plural(recent, "slip")} in the last 30 days`
							: `${recent} in the last 30 days`}
						{start <= addDays(today, -59) && `, ${earlier} in the 30 before`}.
					</p>
				)}
				<div className="mt-7 flex flex-wrap gap-3">
					{habit.archived ? (
						<Button
							variant="outline"
							onClick={() =>
								// Adding an archived habit's name again brings it back.
								addHabit.mutate({
									id: newId(),
									name: habit.name,
									areaId: habit.areaId,
									kind,
									target,
									period,
									weight,
									since: habit.since,
								})
							}
						>
							Bring it back
						</Button>
					) : (
						<>
							<Button variant="outline" onClick={() => show("edit")}>
								Edit
							</Button>
							{!isStop &&
								(paused ? (
									<Button
										variant="outline"
										onClick={() => resumeHabit.mutate({ id, today })}
									>
										Resume
									</Button>
								) : (
									<Button variant="outline" onClick={() => show("pause")}>
										Pause
									</Button>
								))}
						</>
					)}
					<Button variant="outline" onClick={() => show("share")}>
						Share
					</Button>
					<Button variant="outline" onClick={() => show("remove")}>
						{habit.archived ? "Delete" : "Remove"}
					</Button>
				</div>
			</section>

			<section className="mt-12" aria-label="History">
				<div className="mb-6 flex items-center gap-4">
					<h2 className="text-2xl">{year}</h2>
					{start < dates.yearStart(year) && (
						<Button
							variant="outline"
							size="sm"
							onClick={() => setYear(year - 1)}
						>
							See {year - 1}
						</Button>
					)}
					{today >= dates.yearStart(year + 1) && (
						<Button
							variant="outline"
							size="sm"
							onClick={() => setYear(year + 1)}
						>
							See {year + 1}
						</Button>
					)}
				</div>
				<Year
					dates={dates}
					year={year}
					today={today}
					start={start}
					mark={habitMark(habit, hex, today)}
					total={(from, to) => countBetween(entries, from, to)}
				/>
				<p className="mt-6 text-muted-foreground text-sm">
					{isStop
						? "A dark square is a day you slipped. The rest are clean."
						: isCounted(habit)
							? "A full square is a day you hit it. A partly filled one got part of the way."
							: "A filled square is a day you did it."}{" "}
					The number is the month’s total.
				</p>
			</section>

			{noted.length > 0 && (
				<section className="mt-14" aria-label={isStop ? "Slips" : "Notes"}>
					<h2 className="text-3xl!">{isStop ? "What set it off" : "Notes"}</h2>
					<dl className="mt-5 grid grid-cols-[max-content_1fr] gap-x-8 gap-y-2.5">
						{noted.map((d) => (
							<div key={d} className="col-span-2 grid grid-cols-subgrid">
								<dt>
									<Link
										href={d === today ? "/app" : `/app/day/${d}`}
										prefetch={false}
										className="font-semibold"
									>
										{dates.shortDay(d)}
										{dates.year(d) !== dates.year(today) && ` ${dates.year(d)}`}
									</Link>
								</dt>
								<dd className="wrap-anywhere min-w-0 whitespace-pre-line">
									{notes[d] ? (
										<Details minutes={minutes[d]} note={notes[d]} />
									) : (
										<span className="text-muted-foreground">No note</span>
									)}
									{isStop && (entries[d] ?? 0) > 1 && (
										<span className="text-muted-foreground text-sm">
											{" "}
											({times(entries[d] ?? 0)})
										</span>
									)}
								</dd>
							</div>
						))}
					</dl>
				</section>
			)}

			{pauses.length > 0 && (
				<section className="mt-14" aria-label="Pauses">
					<h2 className="text-3xl!">Pauses</h2>
					<ul className="mt-3 max-w-md">
						{pauses.map((p) => (
							<li
								key={p.id}
								className="flex min-h-12 items-center justify-between gap-4 border-b"
							>
								{span(dates, p.from, p.until)}
								<Button
									variant="link"
									aria-label={`Remove the pause ${span(dates, p.from, p.until)}`}
									onClick={() => removePause.mutate({ id, pauseId: p.id })}
								>
									Remove
								</Button>
							</li>
						))}
					</ul>
				</section>
			)}

			<Sheet
				open={open}
				onOpenChange={setOpen}
				title={
					panel === "edit"
						? "Edit habit"
						: panel === "remove"
							? `${habit.archived ? "Delete" : "Remove"} ${habit.name}?`
							: `${panel === "pause" ? "Pause" : "Share"} ${habit.name}`
				}
			>
				{panel === "share" && <ShareForm what={{ habitId: id }} />}
				{panel === "edit" && (
					<HabitForm
						habit={habit}
						areaId={habit.areaId}
						areas={data.areas}
						today={today}
						onDone={close}
					/>
				)}
				{panel === "remove" && (
					<RemoveHabit habit={habit} data={data} today={today} onDone={close} />
				)}
				{panel === "pause" && (
					<PauseForm id={id} today={today} onDone={close} />
				)}
			</Sheet>
		</>
	);
}
