import type { Day } from "@nzd/db/rules";
import { CheckIcon, MinusIcon, PlusIcon } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Circle, rowClass } from "@/components/habit-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { newId } from "@/lib/changes";
import { areaHex } from "@/lib/colors";
import type { Area, Tracked } from "@/lib/types";
import { useTrack } from "@/lib/use-track";
import { cn } from "@/lib/utils";

/** A one-off from something else, like a milestone. Unticking it opens that again. */
export function WinRow({
	win,
	milestoneId,
}: {
	win: Tracked["wins"][number];
	/** If it's from reaching one, unticking it opens that again. */
	milestoneId?: string;
}) {
	const { addWin, removeWin, reachMilestone } = useTrack();
	const { id, day, text } = win;
	return (
		<li>
			<button
				type="button"
				aria-pressed="true"
				onClick={() => {
					removeWin.mutate({ id });
					toast(`Removed ${text}`, {
						action: {
							label: "Undo",
							onClick: () => {
								if (milestoneId)
									reachMilestone.mutate({ id: milestoneId, day, winId: id });
								else addWin.mutate(win);
							},
						},
					});
				}}
				className={rowClass}
			>
				<span className="wrap-anywhere min-w-0">{text}</span>
				<Circle filled>
					<CheckIcon />
				</Circle>
			</button>
		</li>
	);
}

/** The last line of an open folder: write down a one-off or a step back, straight into its area. */
export function WinLine({
	areaId,
	day,
	name,
}: {
	areaId: string | null;
	day: Day;
	name: string;
}) {
	const { addWin, addSetback } = useTrack();
	const [text, setText] = useState("");
	const input = useRef<HTMLInputElement>(null);
	const log = (back: boolean) => {
		if (!text.trim()) return input.current?.focus();
		const entry = { id: newId(), areaId, day, text };
		if (back) addSetback.mutate({ ...entry, note: null });
		else addWin.mutate(entry);
		setText("");
	};
	return (
		<li>
			<form
				className={cn(rowClass, "gap-0")}
				onSubmit={(event) => {
					event.preventDefault();
					log(false);
				}}
			>
				<input
					ref={input}
					value={text}
					onChange={(event) => setText(event.target.value)}
					aria-label={`Something you did for ${name}`}
					placeholder="Something you did"
					maxLength={200}
					autoComplete="off"
					className="h-14 min-w-0 flex-1 bg-transparent outline-none placeholder:text-(--soft)"
				/>
				<button
					type="button"
					aria-label={`Add it to ${name} as a step back`}
					onClick={() => log(true)}
					className="grid size-11 shrink-0 place-items-center rounded-full"
				>
					<Circle>
						<MinusIcon />
					</Circle>
				</button>
				<button
					type="submit"
					aria-label={`Add it to ${name}`}
					className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full"
				>
					<Circle filled={!!text.trim()}>
						<PlusIcon />
					</Circle>
				</button>
			</form>
		</li>
	);
}

/** Write down a one-off, then tap the area it goes in. Enter logs it without one. */
export function WinForm({ areas, day }: { areas: Area[]; day: Day }) {
	const { addWin } = useTrack();
	const [text, setText] = useState("");
	const log = (area?: Area) => {
		if (!text.trim()) return;
		addWin.mutate({ id: newId(), areaId: area?.id ?? null, day, text });
		setText("");
		// Its folder may be closed, so say where it went.
		toast(`Added to ${area?.name ?? "Everything else"}`);
	};
	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				log();
			}}
		>
			<Input
				value={text}
				onChange={(event) => setText(event.target.value)}
				aria-label="Something you did"
				placeholder="Write down something you did"
				maxLength={200}
				autoComplete="off"
				className="h-13 px-4"
			/>
			{text.trim() && (
				<div className="mt-2.5 flex flex-wrap items-center gap-2">
					{areas.length > 0 && <span className="mr-1">Log it under</span>}
					{areas.map((area) => (
						<Button
							key={area.id}
							size="sm"
							className="wrap-anywhere h-auto min-h-10 whitespace-normal text-base text-foreground"
							style={{ background: areaHex(area) }}
							onClick={() => log(area)}
						>
							{area.name}
						</Button>
					))}
					<Button
						type="submit"
						size="sm"
						variant={areas.length ? "outline" : "default"}
						className="h-10 text-base"
					>
						{areas.length ? "No area" : "Log it"}
					</Button>
				</div>
			)}
		</form>
	);
}
