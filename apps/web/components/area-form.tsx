import { COLORS } from "@nzd/db/rules";
import { useState } from "react";
import { ColorField } from "@/components/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
	const pending =
		addArea.isPending || updateArea.isPending || removeArea.isPending;
	const then = { onSuccess: onDone };
	return (
		<form
			className="grid gap-5"
			onSubmit={(event) => {
				event.preventDefault();
				if (area) updateArea.mutate({ id: area.id, name, color }, then);
				else addArea.mutate({ name, color }, then);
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
			<Button type="submit" disabled={pending}>
				{area ? "Save" : "Add area"}
			</Button>
			{area && (
				<p className="text-muted-foreground text-sm">
					<Button
						variant="link"
						disabled={pending}
						onClick={() => removeArea.mutate({ id: area.id }, then)}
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
