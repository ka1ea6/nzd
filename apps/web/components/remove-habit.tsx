import { type Day, doneByDay } from "@nzd/db/rules";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Cards } from "@/components/fields";
import { Ask } from "@/components/reveal";
import { plural } from "@/lib/format";
import { useTRPC } from "@/lib/trpc/client";
import type { Habit, Tracked } from "@/lib/types";
import { useTrack } from "@/lib/use-track";

/** What goes along with a habit when it's deleted. */
function describeLoss({ kind, entries }: Habit, data: Tracked, today: Day) {
	const days = Object.keys(entries);
	if (!days.length) return "Nothing has been logged for it.";
	const done = doneByDay(data);
	const zeros =
		kind === "keep"
			? days.filter((day) => day < today && done[day] === 1).length
			: 0;
	return `The ${plural(days.length, "day")} you logged it ${days.length === 1 ? "goes" : "go"} too.${
		zeros ? ` That turns ${plural(zeros, "day")} into a zero.` : ""
	}`;
}

/** Asks whether to only stop tracking a habit, or delete it for good. An archived one can only be deleted. */
export function RemoveHabit({
	habit,
	data,
	today,
	onDone,
}: {
	habit: Habit;
	data: Tracked;
	today: Day;
	onDone: () => void;
}) {
	const { archiveHabit, removeHabit } = useTrack();
	const trpc = useTRPC();
	const { data: challenges, isPending } = useQuery(
		trpc.challenges.list.queryOptions({ today }),
	);
	const [how, setHow] = useState<"stop" | "delete">(
		habit.archived ? "delete" : "stop",
	);
	const { id, name } = habit;
	const leaves = (challenges ?? [])
		.filter((c) => c.habitId === id)
		.map((c) => c.name);
	const loss = `${describeLoss(habit, data, today)}${
		leaves.length
			? ` You’d leave ${leaves.join(" and ")}, and your notes there go.`
			: ""
	} This can’t be undone.`;
	return (
		<Ask
			action={how === "delete" ? "Delete" : "Remove"}
			// Whether it leaves a challenge isn't known yet.
			disabled={how === "delete" && isPending}
			onCancel={onDone}
			onConfirm={() => {
				if (how === "stop") archiveHabit.mutate({ id });
				else removeHabit.mutate({ id });
				toast(`${how === "stop" ? "Stopped tracking" : "Deleted"} ${name}`);
				onDone();
			}}
		>
			{habit.archived ? (
				loss
			) : (
				<Cards
					legend="What happens to its history?"
					name="remove-how"
					stacked
					value={how}
					onChange={setHow}
					options={[
						{
							value: "stop",
							label: "Stop tracking it",
							hint: "It leaves your lists. Past days keep it, and you can bring it back.",
						},
						{
							value: "delete",
							label: "Delete it and its history",
							hint: loss,
						},
					]}
				/>
			)}
		</Ask>
	);
}
