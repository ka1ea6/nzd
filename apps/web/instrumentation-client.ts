import posthog from "posthog-js";
import { trackClicks } from "@/lib/analytics";
import { hide, hideAttribute, scrub } from "@/lib/scrub";

// Runs once in the browser, before the app does. No key, no analytics.
const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
if (key) {
	posthog.init(key, {
		api_host: "/ingest", // passed on by proxy.ts, so ad blockers don't drop it
		ui_host: process.env.NEXT_PUBLIC_POSTHOG_HOST?.replace(".i.", "."),
		defaults: "2025-11-30",
		before_send: scrub,
		autocapture: false, // `trackClicks` does it without the names of habits
		external_scripts_inject_target: "head", // in the body, React finds a script it didn't put there
		capture_performance: false, // it lists the addresses the app calls
		enable_recording_console_log: false,
		// Set here, so the project's own settings can't show more than this.
		session_recording: {
			maskAllInputs: true,
			maskTextSelector: "*",
			maskTextFn: hide,
			maskAttributeFn: hideAttribute,
			// Pictures from challenges, and the names of files being picked.
			blockSelector: "img, input[type=file]",
			compress_events: false, // so `scrub` can read them. The request is still compressed.
		},
	});
	trackClicks();
}
