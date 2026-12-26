import type { CaptureResult } from "posthog-js";

// What PostHog may see. People write private things here, so anything not known to be ours is hidden.

/** PostHog's own events that we want. The rest carry what's on the page. */
const ALLOWED = new Set(["$pageview", "$pageleave", "$identify", "$snapshot"]);

/** Our own words, so a recording can be followed. Any other text shows as asterisks. */
const OURS = new Set(
	`A zero day|About this challenge|Add a goal|Add a habit|Add a milestone|Add a note or picture|Add an area|Add an email|Add area|Add goal|Add habit|Add to plans|Another day|Anyone|Area|Back to log in|Calendar|Cancel|Challenges|Change|Change email|Colour|Coming up|Copy link|Copy this link|Day|Delete|Delete this challenge|Details|Do you want to|Done today|Edit|Edit area|Edit goal|Edit habit|Edit plan|Email|At a finish line|Ethiopian|Evening reminder|Every day|Every month|Everything done|Everything else|Finish line|First day|Forgot your password?|Goals|Go to Settings|Goal|Gregorian|Habits|How many steps it’s worth|How it ends|How often|I did it today|I slipped|Install the app|It’s open-ended|Invite|Invite people|Join|Just once|Keep doing|Last week|Leave|Leave this challenge|Linked habit|Log in|Log it|Log it under|Log out|Manage|Menu|Milestones on the way|Move to today|Name|New password|Next|No Zero Days|No area|Notes and pictures|Nothing planned for today.|Nothing planned yet.|Nothing shared yet.|Open-ended|Open to everyone|Password|Pause|People I invite|One tick counts for both.|Pick a habit|Pick a new password|Plan something|Plans|Remove|Remove this goal|Remove this plan|Remove this area|Save|Save it|See all|See your progress|Send me a link|Send the link|Set the next goal|Settings|Share|Share it|Shared|Show earlier weeks|Sign up|Skip today|Something you did|Start a challenge|Stop doing|Take a step forward today|Take out|Take someone out|This week|Today|Tomorrow|Track it with|Turn off|Turn on|Undo|Username|What are you working on?|What do you want to do?|What’s next?|When|Where are you now?|Where you’re heading|Who can join|Write down something you did|Your password|Your progress|You did it today|Yours|You’re not in one yet.`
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
