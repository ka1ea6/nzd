import { type Color, type Day, doneByDay } from "@nzd/db/rules";
import type { Area, Tracked } from "./types";

/** Light enough for dark text on every one of them. */
export const HEX: Record<Color, string> = {
	green: "#8fe0b4",
	yellow: "#ffd45c",
	blue: "#a9c8ff",
	pink: "#ffb3cd",
	orange: "#ffb485",
	purple: "#cfbcff",
};
const NO_AREA = "#c9cfe2";

const isPreset = (color: string): color is Color => color in HEX;

/** A custom colour keeps its hue, but never gets too dark for the text or too white to see. */
export const paint = (color: string) =>
	isPreset(color)
		? HEX[color]
		: `oklch(from ${color} clamp(0.75, l, 0.93) c h)`;

export const areaHex = (area?: Pick<Area, "color">) =>
	area ? paint(area.color) : NO_AREA;

/** Sets a block's colour: `.tile` and everything in it read `--c`. */
export const tint = (hex: string) => ({ "--c": hex }) as React.CSSProperties;

/** Equal bands, one for each colour. */
export const bands = (hexes: string[]) =>
	`linear-gradient(${hexes
		.map(
			(hex, i) =>
				`${hex} ${(i / hexes.length) * 100}% ${((i + 1) / hexes.length) * 100}%`,
		)
		.join(", ")})`;

/** Each day that counted, painted with the colours of the areas that moved. */
export function dayFills(data: Tracked): Record<Day, string> {
	const hexes: Record<Day, string[]> = {};
	for (const area of [...data.areas, undefined])
		for (const day of Object.keys(doneByDay(data, area?.id ?? null))) {
			hexes[day] ??= [];
			hexes[day].push(areaHex(area));
		}
	return Object.fromEntries(
		Object.entries(hexes).map(([day, all]) => [day, bands(all)]),
	);
}
