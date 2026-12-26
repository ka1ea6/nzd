import type { AppRouter } from "@nzd/api/trpc";
import type { inferRouterOutputs } from "@trpc/server";

type Outputs = inferRouterOutputs<AppRouter>;
/** What's been done. Someone else's never comes with plans or goals. */
export type Tracked = Omit<Outputs["tracked"], "plans" | "goals">;
export type Plan = Outputs["tracked"]["plans"][number];
export type Challenge = Outputs["challenges"]["get"];
export type Challenges = Outputs["challenges"]["list"];
export type Area = Tracked["areas"][number];
export type Habit = Tracked["habits"][number];
