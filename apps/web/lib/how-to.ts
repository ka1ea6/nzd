/** The tap-by-tap video's parts, and the second each has slid in by. They change when it's made again. */
export const PARTS = [
	{ id: "sign-up", name: "Sign up", start: 0, color: "yellow" },
	{ id: "add-an-area", name: "Add an area", start: 21.6, color: "green" },
	{ id: "add-a-habit", name: "Add a habit", start: 42.4, color: "green" },
	{
		id: "time-or-note",
		name: "Add time or a note",
		start: 67,
		color: "purple",
	},
	{ id: "stop", name: "Stop something", start: 93.4, color: "orange" },
	{
		id: "one-thing",
		name: "Write down one thing",
		start: 114.6,
		color: "pink",
	},
	{ id: "step-back", name: "Log a step back", start: 124, color: "orange" },
	{
		id: "change",
		name: "Change what you wrote",
		start: 150.4,
		color: "purple",
	},
	{ id: "plan", name: "Plan ahead", start: 178.3, color: "blue" },
	{ id: "plan-steps", name: "Plan in steps", start: 216.2, color: "pink" },
	{ id: "calendar", name: "Plan a day to come", start: 260.7, color: "purple" },
	{ id: "goal", name: "Set a goal", start: 291.9, color: "green" },
	{
		id: "missed-day",
		name: "Fill in a missed day",
		start: 329.7,
		color: "yellow",
	},
	{ id: "streak", name: "Keep your streak", start: 350.5, color: "orange" },
	{
		id: "pause",
		name: "Change or pause a habit",
		start: 376.4,
		color: "purple",
	},
	{ id: "remove", name: "Remove a habit", start: 405, color: "blue" },
	{ id: "progress", name: "See your progress", start: 424.1, color: "orange" },
	{ id: "challenge", name: "Start a challenge", start: 439.1, color: "yellow" },
	{ id: "share", name: "Share an area", start: 490, color: "pink" },
	{ id: "settings", name: "Settings", start: 508, color: "blue" },
	{
		id: "install",
		name: "Put it on your phone",
		start: 525.2,
		color: "green",
	},
] as const;

export type Part = (typeof PARTS)[number];
