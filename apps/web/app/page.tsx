import { COLORS } from "@nzd/db/rules";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { GuestHeader } from "@/components/header";
import { Install } from "@/components/install";
import { buttonVariants } from "@/components/ui/button";
import { bands, HEX, tint } from "@/lib/colors";
import { findMe } from "@/lib/me";
import { hasSessionCookie } from "@/lib/session-cookie";

const facts = [
	{
		title: "Name what you’re working on",
		text: "Work, health, a side hustle. Each one gets its own colour, so you can see what’s moving and what has stalled.",
	},
	{
		title: "Steps you repeat",
		text: "Every day, three times a week, twice a year. Each habit follows your schedule, and the ones that matter most can be worth up to 5 steps.",
	},
	{
		title: "Steps you take once",
		text: "Applied for the job, called your mum, fixed the tap. Write one line and the day counts.",
	},
	{
		title: "Things to leave behind",
		text: "Quit something outright or set yourself a limit. A slip takes the day a step back, and the clean days add up.",
	},
];

const example = [
	{
		name: "Health",
		color: "green",
		streak: "15 days in a row",
		steps: [
			{ name: "Go for a walk", about: "12 days in a row", done: true },
			{ name: "Gym", about: "2 of 3 this week" },
			{ name: "Cook at home", about: "3 of 4 this week" },
			{ name: "Book the dentist", about: "Just once" },
		],
	},
	{
		name: "Side hustle",
		color: "yellow",
		streak: "4 days in a row",
		steps: [
			{ name: "Ship one thing", about: "5 of 8 this month" },
			{ name: "Email a customer", about: "Twice a week" },
		],
	},
] as const;

/** Two blocks to try. The steps are checkboxes, so they work without any script. */
function Example() {
	return (
		<div className="grid gap-3">
			{example.map(({ name, color, streak, steps }) => (
				<fieldset key={name} className="tile" style={tint(HEX[color])}>
					<legend className="sr-only">An example: {name}</legend>
					<div className="mb-3 flex items-baseline justify-between gap-3">
						<p className="font-bold text-xl tracking-tight">{name}</p>
						<p className="text-sm">{streak}</p>
					</div>
					<div className="chips grid-cols-2!">
						{steps.map((step) => (
							<label key={step.name} className="chip" data-tap="">
								<input
									type="checkbox"
									className="absolute inset-0 appearance-none"
									defaultChecked={"done" in step}
								/>
								<span className="px-3 py-2.5">
									<span className="block font-semibold">{step.name}</span>
									<span className="mt-1 block text-muted-foreground text-sm">
										{step.about}
									</span>
								</span>
							</label>
						))}
					</div>
				</fieldset>
			))}
		</div>
	);
}

// A made-up year, always the same: mostly one area a day, sometimes two, now and then a gap.
const YEAR = Array.from({ length: 53 * 7 }, (_, i) => {
	const n = (i * 7919 + ((i * i) % 97) * 31) % 100;
	if (n < 7) return undefined;
	const first = HEX[COLORS[n % 4] ?? "green"];
	return n > 68 ? bands([first, HEX[COLORS[(n + 1) % 4] ?? "blue"]]) : first;
});

export default async function Home() {
	// A cookie can outlive its session, and those visitors should still see this page.
	if (hasSessionCookie(new Headers(await headers())) && (await findMe()))
		redirect("/app");
	return (
		<>
			<GuestHeader />
			<main className="mx-auto max-w-5xl">
				<section className="grid items-center gap-x-14 gap-y-10 pt-8 pb-16 md:grid-cols-[1.05fr_1fr] md:pt-14 md:pb-24">
					<div>
						<h1 className="text-[clamp(2.9rem,7vw,4.8rem)]! leading-[0.95]!">
							Take one step forward every day.
						</h1>
						<p className="mt-5 max-w-[40ch] text-lg text-muted-foreground sm:text-xl">
							Whatever your goal is, do one thing towards it today. Small steps
							count. Just don’t leave a gap.
						</p>
						<div className="mt-8 flex flex-wrap gap-3">
							<Link href="/sign-up" className={buttonVariants()}>
								Take the first step
							</Link>
							<Install variant="outline" />
							<Link
								href="/how-to"
								className={buttonVariants({
									variant: "link",
									size: null,
									className: "min-h-11 border-x-0",
								})}
							>
								See how it works
							</Link>
						</div>
					</div>
					<Example />
				</section>

				<section>
					<h2 className="max-w-[20ch] text-[clamp(1.9rem,4vw,2.8rem)]!">
						One step a day fills in a whole year.
					</h2>
					<div
						aria-hidden="true"
						className="mt-7 grid grid-flow-col grid-rows-7 gap-[2px] overflow-hidden max-sm:h-33 max-sm:auto-cols-[1rem] sm:auto-cols-fr sm:gap-1"
					>
						{YEAR.map((fill, i) => (
							<span
								key={i}
								className="rounded-[22%] bg-muted sm:aspect-square"
								style={{ background: fill }}
							/>
						))}
					</div>
				</section>

				<dl className="mt-14 grid gap-x-14 gap-y-9 sm:grid-cols-2 md:mt-20">
					{facts.map(({ title, text }) => (
						<div key={title}>
							<dt className="mb-1.5 font-bold text-xl leading-snug tracking-tight">
								{title}
							</dt>
							<dd className="max-w-[48ch] text-muted-foreground">{text}</dd>
						</div>
					))}
				</dl>
			</main>
		</>
	);
}
