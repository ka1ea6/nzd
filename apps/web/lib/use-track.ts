import type { AppRouter } from "@nzd/api/trpc";
import {
	type MutationFilters,
	type UseMutationOptions,
	useMutation,
	useMutationState,
	useQueryClient,
	useSuspenseQuery,
} from "@tanstack/react-query";
import type { TRPCClientErrorLike } from "@trpc/client";
import { useMemo } from "react";
import { toast } from "sonner";
import * as changes from "./changes";
import { useTRPC } from "./trpc/client";

/** For any call to the API that fails. */
export function showError(error: { message: string; data?: unknown }) {
	// No data means no answer came back.
	if (error.data) toast.error(error.message);
	else toast.error("Can’t reach the server, so that wasn’t saved. Try again.");
}

/** One at a time, so they're saved in the order they were made. */
const SCOPE = { id: "track" };
const isUnsaved: MutationFilters = {
	status: "pending",
	predicate: ({ options }) => options.scope?.id === SCOPE.id,
};

/**
 * Everything that's tracked, with the changes that are still being saved already in it. One that
 * can't be saved drops out by itself.
 */
export function useTracked() {
	const { data } = useSuspenseQuery(useTRPC().tracked.queryOptions());
	const unsaved = useMutationState({
		filters: isUnsaved,
		select: ({ options, state }) => ({
			change: options.meta?.change as changes.Change<unknown>,
			input: state.variables,
		}),
	});
	return useMemo(
		() => unsaved.reduce((now, { change, input }) => change(now, input), data),
		[data, unsaved],
	);
}

/** A change that shows at once through `useTracked`, and is saved behind it. */
function useChange<I, O, J extends I>(
	options: UseMutationOptions<O, TRPCClientErrorLike<AppRouter>, I>,
	change: changes.Change<J>,
) {
	const queryClient = useQueryClient();
	const queryKey = useTRPC().tracked.queryKey();
	const all: UseMutationOptions<O, TRPCClientErrorLike<AppRouter>, J> = {
		mutationKey: options.mutationKey,
		mutationFn: options.mutationFn,
		scope: SCOPE,
		meta: { change },
		// What's on its way is from before this.
		onMutate: () => queryClient.cancelQueries({ queryKey }),
		onSuccess: (_, input) => {
			queryClient.setQueryData(queryKey, (data) => data && change(data, input));
		},
		onError: (error, input) => {
			if (error.data) return showError(error);
			// Its form is closed by now, so what was typed is only here.
			toast.error("Can’t reach the server, so that wasn’t saved.", {
				duration: 20_000,
				action: {
					label: "Try again",
					onClick: () =>
						queryClient
							.getMutationCache()
							.build(queryClient, all)
							.execute(input)
							.catch(() => {}), // already said
				},
			});
		},
		// Only after the last one: before that it would be out of date again right away.
		onSettled: () => {
			if (queryClient.isMutating(isUnsaved) === 1)
				void queryClient.invalidateQueries({ queryKey });
		},
	};
	return useMutation(all);
}

/** Every change to what's tracked. */
export function useTrack() {
	const { habits, wins, setbacks, plans, goals, areas } = useTRPC();
	return {
		mark: useChange(habits.mark.mutationOptions(), changes.mark),
		noteHabit: useChange(habits.note.mutationOptions(), changes.noteHabit),
		addHabit: useChange(habits.add.mutationOptions(), changes.addHabit),
		updateHabit: useChange(
			habits.update.mutationOptions(),
			changes.updateHabit,
		),
		archiveHabit: useChange(
			habits.archive.mutationOptions(),
			changes.archiveHabit,
		),
		removeHabit: useChange(
			habits.remove.mutationOptions(),
			changes.removeHabit,
		),
		pauseHabit: useChange(habits.pause.mutationOptions(), changes.pauseHabit),
		resumeHabit: useChange(
			habits.resume.mutationOptions(),
			changes.resumeHabit,
		),
		removePause: useChange(
			habits.removePause.mutationOptions(),
			changes.removePause,
		),
		addWin: useChange(wins.add.mutationOptions(), changes.addWin),
		removeWin: useChange(wins.remove.mutationOptions(), changes.removeWin),
		updateWin: useChange(wins.update.mutationOptions(), changes.updateWin),
		tickWin: useChange(wins.tick.mutationOptions(), changes.tickWin),
		updateSetback: useChange(
			setbacks.update.mutationOptions(),
			changes.updateSetback,
		),
		tickSetback: useChange(
			setbacks.tick.mutationOptions(),
			changes.tickSetback,
		),
		addSetback: useChange(setbacks.add.mutationOptions(), changes.addSetback),
		removeSetback: useChange(
			setbacks.remove.mutationOptions(),
			changes.removeSetback,
		),
		addPlan: useChange(plans.add.mutationOptions(), changes.addPlan),
		updatePlan: useChange(plans.update.mutationOptions(), changes.updatePlan),
		finishPlan: useChange(plans.done.mutationOptions(), changes.finishPlan),
		tickStep: useChange(plans.tick.mutationOptions(), changes.tickStep),
		removePlan: useChange(plans.remove.mutationOptions(), changes.removePlan),
		addGoal: useChange(goals.add.mutationOptions(), changes.addGoal),
		updateGoal: useChange(goals.update.mutationOptions(), changes.updateGoal),
		reachMilestone: useChange(
			goals.reach.mutationOptions(),
			changes.reachMilestone,
		),
		orderGoals: useChange(goals.order.mutationOptions(), changes.orderGoals),
		removeGoal: useChange(goals.remove.mutationOptions(), changes.removeGoal),
		addArea: useChange(areas.add.mutationOptions(), changes.addArea),
		updateArea: useChange(areas.update.mutationOptions(), changes.updateArea),
		removeArea: useChange(areas.remove.mutationOptions(), changes.removeArea),
	};
}
