import type { Day } from "@nzd/db/rules";
import { CheckIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Circle, rowClass } from "@/components/habit-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { areaHex } from "@/lib/colors";
import type { Area, Tracked } from "@/lib/types";
import { useTrack } from "@/lib/use-track";

/** A one-off that was logged. Unticking it takes it away, with a way back. */
export function WinRow({
	win,
	milestoneId,
}: {
	win: Tracked["wins"][number];
	/** If it's from reaching one, unticking it opens that again. */
	milestoneId?: string;
}) {
	const { addWin, removeWin, reachMilestone } = useTrack();
	const { id, areaId, day, text } = win;
	return (
		<li>
			<button
				type="button"
				aria-pressed="true"
				disabled={removeWin.isPending}
				onClick={() =>
					removeWin.mutate(
						{ id },
						{
							onSuccess: () =>
								toast(`Removed ${text}`, {
									action: {
										label: "Undo",
										onClick: () =>
											milestoneId
												? reachMilestone.mutate({ id: milestoneId, day })
												: addWin.mutate({ areaId, day, text }),
									},
								}),
						},
					)
				}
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

/** The last line of an open folder: write down a one-off, straight into its area. */
export function WinLine({
	areaId,
	day,
	name,
}: {
	areaId: string | null;
	day: Day;
	name: string;
}) {
	const { addWin } = useTrack();
	const [text, setText] = useState("");
	return (
		<li>
			<form
				className={rowClass}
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
					aria-label={`Something you did for ${name}`}
					placeholder="Something you did"
					maxLength={200}
					autoComplete="off"
					className="h-14 min-w-0 flex-1 bg-transparent outline-none placeholder:text-(--soft)"
				/>
				<button
					type="submit"
					aria-label={`Add it to ${name}`}
					disabled={addWin.isPending}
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
		if (text.trim() && !addWin.isPending)
			addWin.mutate(
				{ areaId: area?.id ?? null, day, text },
				{
					onSuccess: () => {
						setText("");
						// Its folder may be closed, so say where it went.
						toast(`Added to ${area?.name ?? "Everything else"}`);
					},
				},
			);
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
							disabled={addWin.isPending}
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
						disabled={addWin.isPending}
					>
						{areas.length ? "No area" : "Log it"}
					</Button>
				</div>
			)}
		</form>
	);
}
