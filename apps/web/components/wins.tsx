import type { Day } from "@nzd/db/rules";
import { XIcon } from "lucide-react";
import { useState } from "react";
import { Steps } from "@/components/habit-chip";
import { Button } from "@/components/ui/button";
import type { Tracked } from "@/lib/types";
import { useTrack } from "@/lib/use-track";

/** A one-off that was logged. */
export function WinChip({ win }: { win: Tracked["wins"][number] }) {
	const { removeWin } = useTrack();
	return (
		<li className="chip" data-done="">
			<div className="min-w-0 flex-1 py-2.5 pl-3">
				<span className="wrap-anywhere block font-semibold">{win.text}</span>
				<span className="mt-1 block text-sm">
					<Steps n={1} />
				</span>
			</div>
			<button
				type="button"
				aria-label={`Remove ${win.text}`}
				disabled={removeWin.isPending}
				onClick={() => removeWin.mutate({ id: win.id })}
				className="grid h-9 w-9 place-items-center"
			>
				<XIcon className="size-4" />
			</button>
		</li>
	);
}

/** The foot of a block: write down a one-off. */
export function WinForm({
	areaId,
	day,
	label,
}: {
	areaId: string | null;
	day: Day;
	label: string;
}) {
	const { addWin } = useTrack();
	const [text, setText] = useState("");
	return (
		<form
			className="mt-3 flex items-center gap-2 border-foreground/40 border-b-2 focus-within:border-foreground"
			onSubmit={(event) => {
				event.preventDefault();
				if (text.trim() && !addWin.isPending)
					addWin.mutate(
						{ areaId, day, text },
						{ onSuccess: () => setText("") },
					);
			}}
		>
			<input
				value={text}
				onChange={(event) => setText(event.target.value)}
				aria-label={label}
				placeholder="Something you did"
				maxLength={200}
				autoComplete="off"
				className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
			/>
			{text.trim() && (
				<Button type="submit" size="sm" disabled={addWin.isPending}>
					Log it
				</Button>
			)}
		</form>
	);
}
