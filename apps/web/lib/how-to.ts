/** The tap-by-tap video's parts, and the second each has slid in by. They change when it's made again. */
export const PARTS = [
	{ id: "sign-up", name: "Sign up", start: 0, color: "yellow" },
	{ id: "add-an-area", name: "Add an area", start: 21.1, color: "green" },
	{ id: "get-around", name: "Get around", start: 41.9, color: "blue" },
	{ id: "add-a-habit", name: "Add a habit", start: 61.9, color: "green" },
	{
		id: "time-or-note",
		name: "Add time or a note",
		start: 86.5,
		color: "purple",
	},
	{ id: "stop", name: "Stop something", start: 112.9, color: "orange" },
	{
		id: "one-thing",
		name: "Write down one thing",
		start: 134.1,
		color: "pink",
	},
	{ id: "step-back", name: "Log a step back", start: 143.6, color: "orange" },
	{
		id: "change",
		name: "Change what you wrote",
		start: 170,
		color: "purple",
	},
	{ id: "plan", name: "Plan ahead", start: 198, color: "blue" },
	{ id: "plan-steps", name: "Plan in steps", start: 235.9, color: "pink" },
	{ id: "calendar", name: "Plan a day to come", start: 280.4, color: "purple" },
	{ id: "goal", name: "Set a goal", start: 311.2, color: "green" },
	{
		id: "missed-day",
		name: "Fill in a missed day",
		start: 349.1,
		color: "yellow",
	},
	{ id: "streak", name: "Keep your streak", start: 369.9, color: "orange" },
	{
		id: "pause",
		name: "Change or pause a habit",
		start: 395.8,
		color: "purple",
	},
	{ id: "remove", name: "Remove a habit", start: 424.4, color: "blue" },
	{ id: "progress", name: "See your progress", start: 443.4, color: "orange" },
	{ id: "challenge", name: "Start a challenge", start: 458.7, color: "yellow" },
	{ id: "share", name: "Share an area", start: 517.8, color: "pink" },
	{ id: "settings", name: "Settings", start: 535.9, color: "blue" },
	{
		id: "install",
		name: "Put it on your phone",
		start: 552.9,
		color: "green",
	},
] as const;

export type Part = (typeof PARTS)[number];
