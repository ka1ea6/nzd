import type { AppRouter } from "@nzd/api/trpc";
import type { inferRouterOutputs } from "@trpc/server";

type Outputs = inferRouterOutputs<AppRouter>;
export type Tracked = Outputs["tracked"];
export type Challenge = Outputs["challenges"]["get"];
export type Challenges = Outputs["challenges"]["list"];
export type Area = Tracked["areas"][number];
export type Habit = Tracked["habits"][number];
