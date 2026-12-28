import type { Day } from "@nzd/db/rules";
import { useState } from "react";
import { DateField } from "@/components/date-field";
import { Button } from "@/components/ui/button";
import { newId } from "@/lib/changes";
import { useTrack } from "@/lib/use-track";

export function PauseForm({
	id,
	today,
	onDone,
}: {
	id: string;
	today: Day;
	onDone: () => void;
}) {
	const { pauseHabit } = useTrack();
	const [from, setFrom] = useState(today);
	const [until, setUntil] = useState("");
	return (
		<form
			className="grid gap-5"
			onSubmit={(event) => {
				event.preventDefault();
				pauseHabit.mutate({
					id,
					pauseId: newId(),
					from,
					until: until || null,
				});
				onDone();
			}}
		>
			<p>
				Paused days can’t break the streak. You can still tick the habit on
				them.
			</p>
			<DateField
				label="First day"
				value={from}
				onChange={(day) => {
					setFrom(day);
					if (day > until) setUntil("");
				}}
				today={today}
			/>
			<div className="grid gap-1.5">
				<DateField
					label="Last day"
					value={until}
					onChange={setUntil}
					today={today}
					min={from}
					empty="Not sure yet"
				/>
				<p className="text-muted-foreground text-sm">
					If you don’t know yet, resume when you’re back.
				</p>
			</div>
			<Button type="submit">Pause</Button>
		</form>
	);
}
