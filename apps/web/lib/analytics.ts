import posthog from "posthog-js";
import { hide } from "./scrub";

/** Counts something people do. Only ever a name, never what they typed. Does nothing without a key. */
export function track(event: string) {
	if (posthog.__loaded) posthog.capture(event);
}

/** Ties what follows to an account. */
export function identify(id: string, username: string) {
	if (posthog.__loaded) posthog.identify(id, { username });
}

/** After logging out, so the next person on this device is someone else. */
export function forget() {
	if (posthog.__loaded) posthog.reset();
}

/**
 * Which of our buttons and links get used. PostHog can count clicks itself, but it would send what
 * they say, and here that's often the name of a habit.
 */
export function trackClicks() {
	addEventListener(
		"click",
		({ target }) => {
			// A click on a label comes round again for its input.
			if (!(target instanceof Element) || target.matches("input")) return;
			const hit = target.closest("button, a, label");
			if (!hit) return;
			const label = hit.getAttribute("aria-label") ?? hit.textContent;
			posthog.capture("clicked", { label: hide(label.trim()) });
		},
		true, // before the page reacts and it's gone
	);
}
