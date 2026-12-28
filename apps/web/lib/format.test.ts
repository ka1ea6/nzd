import assert from "node:assert/strict";
import { test } from "node:test";
import { duration, toMinutes } from "./format.ts";

test("a length of time is read the way it's written, and other ways", () => {
	for (const m of [5, 45, 60, 80, 1440])
		assert.equal(toMinutes(duration(m)), m);
	for (const [text, m] of [
		["", 0],
		["45", 45],
		["45 min", 45],
		["1h20", 80],
		["1.5h", 90],
		["2 hours 5 minutes", 125],
		["25h", null],
		["a while", null],
		["1:20", null],
	] as const)
		assert.equal(toMinutes(text), m, text);
});
