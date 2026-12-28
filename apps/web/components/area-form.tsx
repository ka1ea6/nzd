import { COLORS } from "@nzd/db/rules";
import { useState } from "react";
import { toast } from "sonner";
import { ColorField } from "@/components/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isAreaTaken, newId } from "@/lib/changes";
import type { Area } from "@/lib/types";
import { useTrack } from "@/lib/use-track";

/** A colour no other area has yet, while there is one. */
const nextColor = (areas: Area[]) =>
	COLORS.find((c) => !areas.some((a) => a.color === c)) ??
	COLORS[areas.length % COLORS.length] ??
	COLORS[0];

export function AreaForm({
	area,
	areas,
	onDone,
}: {
	area?: Area;
	areas: Area[];
	onDone: () => void;
}) {
	const { addArea, updateArea, removeArea } = useTrack();
	const [name, setName] = useState(area?.name ?? "");
	const [color, setColor] = useState<string>(area?.color ?? nextColor(areas));
	return (
		<form
			className="grid gap-5"
			onSubmit={(event) => {
				event.preventDefault();
				if (isAreaTaken(areas, { id: area?.id, name })) {
					toast.error("You already have an area with that name.");
					return;
				}
				if (area) updateArea.mutate({ id: area.id, name, color });
				else addArea.mutate({ id: newId(), name, color });
				onDone();
			}}
		>
			<div className="grid gap-1.5">
				<label htmlFor="area-name">Name</label>
				<Input
					id="area-name"
					value={name}
					onChange={(event) => setName(event.target.value)}
					required
					maxLength={40}
					autoComplete="off"
				/>
			</div>
			<ColorField color={color} onChange={setColor} />
			<Button type="submit">{area ? "Save" : "Add area"}</Button>
			{area && (
				<p className="text-muted-foreground text-sm">
					<Button
						variant="link"
						onClick={() => {
							removeArea.mutate({ id: area.id });
							onDone();
						}}
					>
						Remove this area
					</Button>
					<br />
					Its habits and history move to Everything else.
				</p>
			)}
		</form>
	);
}
