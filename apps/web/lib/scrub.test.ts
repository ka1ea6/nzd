import assert from "node:assert/strict";
import { test } from "node:test";
import { hide, hideAttribute, scrub } from "./scrub.ts";

const event = (name: string, properties: object) =>
	({ uuid: "1", event: name, properties }) as never;

test("secrets and page titles never reach PostHog", () => {
	const secret = "0b9d6c1e-6f1a-4c53-9d0e-1d2f3a4b5c6d";
	const url = `https://x.test/s/${secret}`;
	const sent = scrub({
		...(event("$pageview", {
			$current_url: url,
			$pathname: `/s/${secret}`,
			$referrer: "https://x.test/reset-password?utm=a&token=hunter2",
			title: "Smoking",
		}) as object),
		$set_once: { $initial_current_url: url },
	} as never);
	const text = JSON.stringify(sent);
	for (const bad of [secret, "hunter2", "Smoking"])
		assert.ok(!text.includes(bad), bad);
	assert.equal(sent?.properties.$pathname, "/s/[id]");
	assert.ok(text.includes("utm=a"));
});

test("only page views and our own events are sent", () => {
	for (const name of ["$autocapture", "$exception", "$heatmap"])
		assert.equal(scrub(event(name, {})), null, name);
	assert.equal(scrub(event("habits.mark", {}))?.event, "habits.mark");
});

test("our own words can be read, and nobody else's", () => {
	assert.equal(hide("Add a habit"), "Add a habit");
	assert.equal(hide("Quit smoking"), "**** *******");
	assert.equal(hideAttribute("aria-label", "Done: Call mum"), "***** **** ***");
	assert.equal(hideAttribute("class", "tile"), "tile");
});
