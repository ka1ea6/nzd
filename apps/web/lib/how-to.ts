/** The tap-by-tap video's parts, and the second each has slid in by. They change when it's made again. */
export const PARTS = [
	{ id: "sign-up", name: "Sign up", start: 0, color: "yellow" },
	{ id: "add-an-area", name: "Add an area", start: 21.1, color: "green" },
	{ id: "add-a-habit", name: "Add a habit", start: 41.8, color: "green" },
	{ id: "stop", name: "Stop something", start: 66.3, color: "orange" },
	{ id: "one-thing", name: "Write down one thing", start: 87.5, color: "pink" },
	{ id: "plan", name: "Plan ahead", start: 97, color: "blue" },
	{ id: "calendar", name: "Plan a day to come", start: 134.9, color: "purple" },
	{ id: "goal", name: "Set a goal", start: 167.3, color: "green" },
	{
		id: "missed-day",
		name: "Fill in a missed day",
		start: 205.1,
		color: "yellow",
	},
	{ id: "streak", name: "Keep your streak", start: 225, color: "orange" },
	{
		id: "pause",
		name: "Change or pause a habit",
		start: 250.9,
		color: "purple",
	},
	{ id: "progress", name: "See your progress", start: 279.4, color: "orange" },
	{ id: "challenge", name: "Start a challenge", start: 294.5, color: "yellow" },
	{ id: "share", name: "Share an area", start: 345.4, color: "pink" },
	{ id: "settings", name: "Settings", start: 363.4, color: "blue" },
	{
		id: "install",
		name: "Put it on your phone",
		start: 380.5,
		color: "green",
	},
] as const;

export type Part = (typeof PARTS)[number];
