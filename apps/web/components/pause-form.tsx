import type { Day } from "@nzd/db/rules";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
				pauseHabit.mutate(
					{ id, from, until: until || null },
					{ onSuccess: onDone },
				);
			}}
		>
			<p>
				Paused days can’t break the streak. You can still tick the habit on
				them.
			</p>
			<div className="grid gap-1.5">
				<label htmlFor="pause-from">First day</label>
				<Input
					id="pause-from"
					type="date"
					value={from}
					onChange={(event) => setFrom(event.target.value)}
					required
				/>
			</div>
			<div className="grid gap-1.5">
				<label htmlFor="pause-until">Last day</label>
				<Input
					id="pause-until"
					type="date"
					value={until}
					min={from}
					onChange={(event) => setUntil(event.target.value)}
					aria-describedby="pause-hint"
				/>
				<p id="pause-hint" className="text-muted-foreground text-sm">
					Leave it empty if you don’t know yet, and resume when you’re back.
				</p>
			</div>
			<Button type="submit" disabled={pauseHabit.isPending}>
				Pause
			</Button>
		</form>
	);
}
