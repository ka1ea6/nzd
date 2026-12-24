"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CopyLink, People } from "@/components/people";
import { Sheet } from "@/components/reveal";
import { Button } from "@/components/ui/button";
import { useTRPC } from "@/lib/trpc/client";
import { showError } from "@/lib/use-track";

type What = { areaId: string } | { habitId: string };

/** Who can see an area or a habit: people by name, and anyone with the link. */
export function ShareForm({ what }: { what: What }) {
	const trpc = useTRPC();
	const queryClient = useQueryClient();
	const { data } = useQuery(trpc.shares.get.queryOptions(what));
	const options = {
		onSuccess: () =>
			queryClient.invalidateQueries({
				queryKey: trpc.shares.get.queryKey(what),
			}),
		onError: showError,
	};
	const add = useMutation(trpc.shares.addPerson.mutationOptions(options));
	const remove = useMutation(trpc.shares.removePerson.mutationOptions(options));
	const setLink = useMutation(trpc.shares.setLink.mutationOptions(options));

	return (
		<div className="grid gap-6">
			<p>
				{"areaId" in what
					? "They see its habits, streaks and everything you wrote down in it. "
					: "They see its streak and its history. "}
				They can’t change anything, and what set off a slip always stays
				private.
			</p>
			<People
				label="Share with someone"
				action="Share"
				names={data?.people ?? []}
				pending={add.isPending || remove.isPending}
				onAdd={(username, then) => add.mutate({ what, username }, then)}
				onRemove={(username) => remove.mutate({ what, username })}
			/>
			<div>
				<label className="flex min-h-11 items-center gap-3 font-semibold">
					<input
						type="checkbox"
						className="size-5 accent-foreground"
						checked={!!data?.link}
						disabled={!data || setLink.isPending}
						onChange={(event) =>
							setLink.mutate({ what, on: event.target.checked })
						}
					/>
					Anyone with the link can see it
				</label>
				{data?.link ? (
					<>
						<p className="mt-1 mb-3 text-muted-foreground text-sm">
							No account needed. If you turn this off, the link stops working
							for good.
						</p>
						<CopyLink path={`/s/${data.link}`} />
					</>
				) : (
					<p className="mt-1 text-muted-foreground text-sm">
						Off, so only the people you add can see it.
					</p>
				)}
			</div>
		</div>
	);
}

/** Opens the same form from the list of what you share. */
export function ManageShare({ what, name }: { what: What; name: string }) {
	const router = useRouter();
	const [open, setOpen] = useState(false);
	return (
		<>
			<Button
				variant="outline"
				size="sm"
				aria-label={`Change who sees ${name}`}
				onClick={() => setOpen(true)}
			>
				Change
			</Button>
			<Sheet
				open={open}
				onOpenChange={(next) => {
					setOpen(next);
					if (!next) router.refresh();
				}}
				title={`Share ${name}`}
			>
				<ShareForm what={what} />
			</Sheet>
		</>
	);
}

/** Takes something someone shared with you off your list. */
export function LeaveShare({ id }: { id: string }) {
	const trpc = useTRPC();
	const router = useRouter();
	const leave = useMutation(
		trpc.shares.leave.mutationOptions({
			onSuccess: () => router.push("/app/shared"),
			onError: showError,
		}),
	);
	return (
		<Button
			variant="link"
			disabled={leave.isPending}
			onClick={() => leave.mutate({ id })}
		>
			Take this off my list
		</Button>
	);
}
