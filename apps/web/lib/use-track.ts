import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "./trpc/client";

/** For any call to the API that fails. */
export function showError(error: { message: string; data?: unknown }) {
	// No data means no answer came back.
	toast.error(
		error.data
			? error.message
			: "Can’t reach the server, so that wasn’t saved. Try again.",
	);
}

/** Every change to what's tracked. Each one refetches the whole history when it's saved. */
export function useTrack() {
	const trpc = useTRPC();
	const queryClient = useQueryClient();
	const queryKey = trpc.tracked.queryKey();
	const refetch = () => queryClient.invalidateQueries({ queryKey });
	const slow = { onSuccess: refetch, onError: showError };

	return {
		/** Shows at once, and goes back with a message if it can't be saved. */
		mark: useMutation(
			trpc.habits.mark.mutationOptions({
				// One at a time, so two quick taps are saved in the order they were made.
				scope: { id: "mark" },
				onMutate: async ({ id, day, count }) => {
					await queryClient.cancelQueries({ queryKey });
					const before = queryClient.getQueryData(queryKey);
					queryClient.setQueryData(
						queryKey,
						(data) =>
							data && {
								...data,
								habits: data.habits.map((h) => {
									if (h.id !== id) return h;
									const { [day]: _, ...entries } = h.entries;
									if (count > 0) entries[day] = count;
									return { ...h, entries };
								}),
							},
					);
					return { before };
				},
				onError: (error, _input, result) => {
					queryClient.setQueryData(queryKey, result?.before);
					showError(error);
				},
				// Not while another tick is on its way: the refetch would briefly undo it.
				onSettled: () => {
					if (queryClient.isMutating() === 1) return refetch();
				},
			}),
		),
		addWin: useMutation(trpc.wins.add.mutationOptions(slow)),
		removeWin: useMutation(trpc.wins.remove.mutationOptions(slow)),
		addPlan: useMutation(trpc.plans.add.mutationOptions(slow)),
		updatePlan: useMutation(trpc.plans.update.mutationOptions(slow)),
		finishPlan: useMutation(trpc.plans.done.mutationOptions(slow)),
		removePlan: useMutation(trpc.plans.remove.mutationOptions(slow)),
		addGoal: useMutation(trpc.goals.add.mutationOptions(slow)),
		updateGoal: useMutation(trpc.goals.update.mutationOptions(slow)),
		reachMilestone: useMutation(trpc.goals.reach.mutationOptions(slow)),
		removeGoal: useMutation(trpc.goals.remove.mutationOptions(slow)),
		addHabit: useMutation(trpc.habits.add.mutationOptions(slow)),
		updateHabit: useMutation(trpc.habits.update.mutationOptions(slow)),
		noteSlip: useMutation(trpc.habits.note.mutationOptions(slow)),
		pauseHabit: useMutation(trpc.habits.pause.mutationOptions(slow)),
		resumeHabit: useMutation(trpc.habits.resume.mutationOptions(slow)),
		removePause: useMutation(trpc.habits.removePause.mutationOptions(slow)),
		archiveHabit: useMutation(trpc.habits.archive.mutationOptions(slow)),
		addArea: useMutation(trpc.areas.add.mutationOptions(slow)),
		updateArea: useMutation(trpc.areas.update.mutationOptions(slow)),
		removeArea: useMutation(trpc.areas.remove.mutationOptions(slow)),
	};
}
