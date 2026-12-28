import {
	COLORS,
	CUSTOM_COLOR,
	type Kind,
	MAX_MINUTES,
	MAX_TARGET,
	type Period,
} from "@nzd/db/rules";
import { CheckIcon, MinusIcon, PencilIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { HEX, paint, tint } from "@/lib/colors";
import { duration, toMinutes } from "@/lib/format";
import { cn } from "@/lib/utils";

// The choices the forms share. Radio buttons underneath, so arrow keys work.

export const selectClass =
	"h-11 w-full min-w-0 rounded-lg bg-(--control) pr-10 pl-3 text-base";

export const textareaClass =
	"field-sizing-content min-h-24 w-full resize-none rounded-lg bg-(--control) px-3 py-2.5 placeholder:text-muted-foreground";

const focus =
	"has-focus-visible:outline-3 has-focus-visible:outline-foreground has-focus-visible:outline-offset-2";

/** Two choices, with a line on what each means if it needs one. */
export function Cards<T extends string>({
	legend,
	name,
	value,
	onChange,
	options,
	stacked,
}: {
	legend: string;
	name: string;
	value: T;
	onChange: (value: T) => void;
	options: { value: T; label: string; hint?: string; color?: string }[];
	/** One above the other, for longer hints. */
	stacked?: boolean;
}) {
	return (
		<fieldset className={cn("grid gap-2.5", !stacked && "grid-cols-2")}>
			<legend className="mb-1.5">{legend}</legend>
			{options.map((o) => (
				<label
					key={o.value}
					className={cn(
						"grid min-h-11 content-center group rounded-lg bg-(--control) px-3 py-2 leading-snug has-checked:bg-foreground has-checked:text-white",
						!o.hint && "text-center",
						o.color && "has-checked:bg-(--c) has-checked:text-foreground",
						focus,
					)}
					style={o.color ? tint(o.color) : undefined}
				>
					<input
						type="radio"
						name={name}
						className="sr-only"
						checked={value === o.value}
						onChange={() => onChange(o.value)}
					/>
					<span className="block font-bold">
						{o.color && (
							<CheckIcon className="mr-1.5 mb-0.5 hidden size-4 stroke-3 group-has-checked:inline" />
						)}
						{o.label}
					</span>
					{o.hint && <span className="block text-sm">{o.hint}</span>}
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
		<div className="flex gap-2">
			{options.map((option) => (
				<label
					key={option}
					className={cn(
						"grid h-11 flex-auto basis-10 place-items-center whitespace-nowrap rounded-lg px-2 bg-(--control) font-semibold has-checked:bg-foreground has-checked:text-white",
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
					<span className="block first-letter:uppercase">{option}</span>
				</label>
			))}
		</div>
	);
}

/** What a period starts at: every day, or not at all. */
const START = { keep: 1, stop: 0 };

/** Day, week, month or year, and how many times in it. */
export function HowOften<P extends Period>({
	kind,
	period,
	times,
	onChange,
	periods,
	unit = "time",
}: {
	kind: Kind;
	period: P;
	/** As typed, so it can be empty for a moment. */
	times: string;
	onChange: (period: P, times: string) => void;
	periods: readonly P[];
	unit?: string;
}) {
	const n = Math.trunc(Number(times));
	const min = kind === "stop" && period === "day" ? 0 : 1;
	const max = kind === "keep" ? MAX_TARGET[period] : 999;
	const simple = times !== "" && period === "day" && n === START[kind];
	const step = (by: number, label: string, Icon: typeof PlusIcon) => (
		<button
			type="button"
			aria-label={label}
			disabled={by < 0 ? n <= min : n >= max}
			onClick={() =>
				onChange(period, String(Math.min(max, Math.max(min, n + by))))
			}
			className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-foreground/8 disabled:opacity-30"
		>
			<Icon className="size-5" />
		</button>
	);
	return (
		<fieldset>
			<legend className="mb-1.5">How often</legend>
			<Pills
				name="period"
				value={period}
				onChange={(p) => onChange(p, p === "day" ? String(START[kind]) : "3")}
				options={periods}
			/>
			<div className="mt-2 flex items-center justify-between rounded-lg bg-(--control)">
				{step(-1, "Fewer", MinusIcon)}
				{/* The number is always there to type in, but plain words cover it until it's tapped. */}
				<label className="group relative flex h-11 flex-1 items-center justify-center gap-1.5">
					{simple && (
						<span className="group-focus-within:hidden">
							{kind === "keep" ? "Every day" : "Not at all"}
						</span>
					)}
					<input
						type="number"
						aria-label="How many times"
						className={cn(
							"h-8 rounded-md bg-background text-center font-bold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none",
							simple && "not-focus:sr-only",
						)}
						style={{ width: `${Math.max(times.length, 1) + 2}ch` }}
						value={times}
						onChange={(event) => onChange(period, event.target.value)}
						required
						min={min}
						max={max}
					/>
					<span className={cn(simple && "hidden group-focus-within:inline")}>
						{n === 1 ? unit : `${unit}s`} a {period}
						{kind === "stop" && " at most"}
					</span>
				</label>
				{step(1, "More", PlusIcon)}
			</div>
		</fieldset>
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
						!custom && "bg-(--control)",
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

/** How far the bar goes, in minutes. Once it's full, it stretches to the next one. */
const LENGTHS = [180, 360, 720];
const lengthFor = (minutes: number) =>
	LENGTHS.find((length) => minutes < length) ?? MAX_MINUTES;

/** How long something took: drag the bar, or type it. 0 is for not saying. */
export function HowLong({
	value,
	onChange,
	hex,
}: {
	value: number;
	onChange: (minutes: number) => void;
	/** What the bar fills up with. */
	hex: string;
}) {
	/** Only while it's being typed. */
	const [typed, setTyped] = useState<string>();
	const [max, setMax] = useState(lengthFor(value));
	/** Back at 0 it starts over, for whoever went too far. */
	const stretch = (minutes: number) =>
		setMax((now) => Math.max(minutes && now, lengthFor(minutes)));
	const isWrong = typed !== undefined && toMinutes(typed) === null;
	const text = value && value < 60 ? `${value} min` : duration(value);
	return (
		<div style={tint(hex)}>
			<div className="flex items-baseline justify-between gap-4">
				<label htmlFor="how-long">How long?</label>
				<input
					id="how-long"
					ref={(input) =>
						input?.setCustomValidity(
							isWrong ? "Try 45, 1h 20m or 2h. A day at most." : "",
						)
					}
					value={typed ?? text}
					onFocus={(event) => event.target.select()}
					onChange={(event) => {
						setTyped(event.target.value);
						const minutes = toMinutes(event.target.value);
						if (minutes === null) return;
						onChange(minutes);
						stretch(minutes);
					}}
					onBlur={() => !isWrong && setTyped(undefined)}
					placeholder="Not set"
					inputMode="numeric"
					autoComplete="off"
					className="h-11 w-40 rounded-lg bg-transparent px-1.5 text-right font-bold text-3xl tracking-tight placeholder:font-normal placeholder:text-base placeholder:text-muted-foreground placeholder:tracking-normal"
				/>
			</div>
			<input
				type="range"
				ref={(bar) => {
					// The browser's own event, for when it's let go of: React's is for every move, and
					// stretching under a finger would make it jump.
					const letGo = () => bar && stretch(Number(bar.value));
					bar?.addEventListener("change", letGo);
					return () => bar?.removeEventListener("change", letGo);
				}}
				aria-label="How long it took"
				aria-valuetext={text || "Not set"}
				min={0}
				max={max}
				step={max > 360 ? 15 : 5}
				value={value}
				onChange={(event) => {
					setTyped(undefined);
					onChange(Number(event.target.value));
				}}
				className="bar mt-1"
				style={{ "--at": value / max } as React.CSSProperties}
			/>
			<div
				aria-hidden
				className="mt-1.5 flex justify-between px-1.5 text-muted-foreground text-sm"
			>
				{[0, 1, 2, 3].map((third) => (
					<span key={third}>{duration((max / 3) * third) || 0}</span>
				))}
			</div>
		</div>
	);
}
