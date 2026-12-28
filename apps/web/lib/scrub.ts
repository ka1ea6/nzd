import type { CaptureResult } from "posthog-js";

// What PostHog may see. People write private things here, so anything not known to be ours is hidden.

/** PostHog's own events that we want. The rest carry what's on the page. */
const ALLOWED = new Set(["$pageview", "$pageleave", "$identify", "$snapshot"]);

/** Our own words, so a recording can be followed. Any other text shows as asterisks. */
const OURS = new Set(
	`A zero day|About this challenge|Add a goal|Add a habit|Add a milestone|Add a note|Add a note or picture|Add a step|Add an area|Add an email|Add area|Add goal|Add habit|Add time or a note|Add to plans|Another day|Anyone|Area|At a finish line|Back to log in|Calendar|Cancel|Challenges|Change|Change email|Change or pause a habit|Change what you wrote|Colour|Coming up|Copy link|Count every step|Copy this link|Day|Delete|Delete this challenge|Delete it and its history|Details|Do you want to|Done|Done today|Each one you tick is a step forward.|Edit|Edit area|Edit goal|Edit habit|Edit plan|Email|Ethiopian|Evening reminder|Every day|Every month|Every step is done. Tick the plan to finish it.|Everything done|Everything else|Fill in a missed day|Finish line|First day|Forgot your password?|Go to Settings|Goal|Goals|Get around|Gregorian|Habits|How it ends|How many steps it’s worth|How long?|How often|How to use it|How to use No Zero Days|I did it today|I slipped|In 2 minutes|Install the app|Invite|Invite people|It was a|It’s open-ended|Join|Jump to a part|Just once|Keep doing|Keep your streak|Last week|Leave|Leave this challenge|Linked habit|Log in|Log it|Log a step back|Log it under|Log out|Manage|Menu|Milestones on the way|Mute|Move to today|Name|New password|Next|No area|No Zero Days|Note|Notes|Notes and pictures|Nothing planned for today.|Nothing planned yet.|Nothing shared yet.|One tick counts for both.|Only the whole plan counts, once it’s done.|Open to everyone|Open-ended|Password|Pause|People I invite|Pick a habit|Pick a new password|Plan a day to come|Plan ahead|Plan in steps|Plan something|Plans|Put it on your phone|Remove|Remove a habit|Remove this area|Remove this goal|Remove this plan|Save|Save it|See all|See how it works|See your progress|Send me a link|Send the link|Set a goal|Set the next goal|Settings|Share|Share an area|Share it|Share this part|Shared|Show earlier weeks|Sign up|Skip today|Something you did|Start a challenge|Step back|Step forward|Steps|Stop doing|Stop something|Stop tracking it|Take a step forward today|Take out|Take someone out|Tap by tap|This week|Time|Today|Tomorrow|Track it with|Turn off|Turn off on this device|Turn on|Turn on for this device|Turn on notifications|Undo|Username|What are you working on?|What did you do?|What happened?|What happens to its history?|What set it off?|What do you want to do?|What’s next?|When|Where are you now?|Where you’re heading|Who can join|Write down one thing|Write down something you did|You did it today|Your password|Your progress|Yours|You’re not in one yet.`
		.toLowerCase()
		.split("|"),
);

export const hide = (text: string) =>
	OURS.has(text.trim().toLowerCase()) ? text : text.replace(/\S/g, "*");

/** The labels read out by screen readers often have a habit's name in them. */
export const hideAttribute = (name: string, value: string) =>
	["aria-label", "title", "alt", "placeholder", "value", "content"].includes(
		name,
	)
		? hide(value)
		: value;

/** Drops the events we don't want, page titles, and the secrets in links that open something. */
export function scrub(event: CaptureResult | null): CaptureResult | null {
	if (!event || (event.event.startsWith("$") && !ALLOWED.has(event.event)))
		return null;
	// Addresses are in a dozen properties and all through a recording, so clean them all at once.
	const clean = <T>(value: T): T =>
		value &&
		JSON.parse(
			JSON.stringify(value)
				.replace(/\/s\/[0-9a-f-]{36}/gi, "/s/[id]")
				.replace(/([?&]token=)[^"&#]*/gi, "$1[token]"),
		);
	const { title: _, ...properties } = clean(event.properties);
	return {
		...event,
		properties,
		$set: clean(event.$set),
		$set_once: clean(event.$set_once),
	};
}
