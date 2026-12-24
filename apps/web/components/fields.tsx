import { COLORS, CUSTOM_COLOR } from "@nzd/db/rules";
import { PencilIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { HEX, paint } from "@/lib/colors";
import { cn } from "@/lib/utils";

// The choices the forms share. Radio buttons underneath, so arrow keys work.

export const selectClass =
	"h-11 w-full min-w-0 rounded-lg border-2 border-input bg-white px-2.5 text-base";

const focus =
	"has-focus-visible:outline-3 has-focus-visible:outline-foreground has-focus-visible:outline-offset-2";

/** Two choices, each with a line on what it means. */
export function Cards<T extends string>({
	legend,
	name,
	value,
	onChange,
	options,
}: {
	legend: string;
	name: string;
	value: T;
	onChange: (value: T) => void;
	options: { value: T; label: string; hint: string }[];
}) {
	return (
		<fieldset className="grid grid-cols-2 gap-2.5">
			<legend className="mb-1.5">{legend}</legend>
			{options.map((o) => (
				<label
					key={o.value}
					className={cn(
						"rounded-lg border-2 border-foreground px-3 py-2 leading-snug has-checked:bg-foreground has-checked:text-white",
						focus,
					)}
				>
					<input
						type="radio"
						name={name}
						className="sr-only"
						checked={value === o.value}
						onChange={() => onChange(o.value)}
					/>
					<span className="block font-bold">{o.label}</span>
					<span className="block text-sm">{o.hint}</span>
				</label>
			))}
		</fieldset>
	);
}

/** A row of short choices. */
export function Pills<T extends string | number>({
	name,
	value,
	onChange,
	options,
}: {
	name: string;
	value: T;
	onChange: (value: T) => void;
	options: readonly T[];
}) {
	return (
		<div className="grid auto-cols-fr grid-flow-col gap-2">
			{options.map((option) => (
				<label
					key={option}
					className={cn(
						"grid h-11 place-items-center rounded-lg border-2 border-input font-semibold has-checked:border-foreground has-checked:bg-foreground has-checked:text-white",
						focus,
					)}
				>
					<input
						type="radio"
						name={name}
						className="sr-only"
						checked={value === option}
						onChange={() => onChange(option)}
					/>
					{option}
				</label>
			))}
		</div>
	);
}

/** One of the six colours, or any other. */
export function ColorField({
	color,
	onChange,
}: {
	color: string;
	onChange: (color: string) => void;
}) {
	const [custom, setCustom] = useState(CUSTOM_COLOR.test(color) ? color : "");
	const swatch =
		"relative h-11 rounded-lg outline-offset-2 has-focus-visible:ring-3 has-focus-visible:ring-foreground/40 has-focus-visible:ring-offset-6";
	return (
		<fieldset>
			<legend className="mb-1.5">Colour</legend>
			<div className="grid grid-cols-7 gap-2">
				{COLORS.map((c) => (
					<label
						key={c}
						className={cn(swatch, "has-checked:outline-3")}
						style={{ background: HEX[c] }}
					>
						<input
							type="radio"
							name="color"
							className="sr-only"
							aria-label={c}
							checked={color === c}
							onChange={() => onChange(c)}
						/>
					</label>
				))}
				<label
					data-on={color === custom || undefined}
					title="Custom colour"
					className={cn(
						swatch,
						"grid place-items-center data-on:outline-3",
						!custom && "border-2 border-input border-dashed",
					)}
					style={{ background: custom && paint(custom) }}
				>
					{custom ? (
						<PencilIcon className="size-4" />
					) : (
						<PlusIcon className="size-5" />
					)}
					{/* Invisible rather than hidden, so the picker opens next to it. */}
					<input
						type="color"
						className="absolute inset-0 size-full cursor-pointer opacity-0"
						aria-label="Custom colour"
						value={custom || HEX.blue}
						onClick={() => custom && onChange(custom)}
						onChange={(event) => {
							setCustom(event.target.value);
							onChange(event.target.value);
						}}
					/>
				</label>
			</div>
			{color === custom && (
				<p className="mt-2 text-muted-foreground text-sm">
					Very dark or pale colours are softened so the text stays readable.
				</p>
			)}
		</fieldset>
	);
}
