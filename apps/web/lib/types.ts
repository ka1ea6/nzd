import type { AppRouter } from "@nzd/api/trpc";
import type { inferRouterOutputs } from "@trpc/server";

type Outputs = inferRouterOutputs<AppRouter>;
/** A one-off, with the time it was logged. */
export type Win = Outputs["tracked"]["wins"][number];
/** What's been done. Someone else's never comes with plans, goals or times. */
export type Tracked = Omit<Outputs["tracked"], "plans" | "goals" | "wins"> & {
	wins: Omit<Win, "loggedAt">[];
};
export type Plan = Outputs["tracked"]["plans"][number];
export type Goal = Outputs["tracked"]["goals"][number];
export type Milestone = Goal["milestones"][number];
export type Challenge = Outputs["challenges"]["get"];
export type Challenges = Outputs["challenges"]["list"];
export type Area = Tracked["areas"][number];
export type Habit = Tracked["habits"][number];
