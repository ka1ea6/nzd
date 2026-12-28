"use client";

import { usePathname } from "next/navigation";
import { pages } from "@/components/menu";
import { cn } from "@/lib/utils";

const Block = ({ className }: { className: string }) => (
	<div className={cn("rounded-xl bg-muted", className)} />
);

/**
 * The outline of the page that's on its way. The browser has it before the tap, so the page changes
 * at once.
 */
export function Loading() {
	const path = usePathname();
	const isDay = path === "/app" || path.startsWith("/app/day/");
	// These always have the same title. Today's says how the day is going.
	const title = !isDay && pages.find((page) => page.href === path)?.name;
	return (
		<div aria-busy="true" className="min-h-[75dvh] pt-4 md:pt-8">
			<p role="status" className="sr-only">
				Loading
			</p>
			{title && <h1>{title}</h1>}
			<div className="animate-pulse motion-reduce:animate-none">
				{isDay ? (
					<>
						<Block className="h-9 w-4/5 max-w-md" />
						<Block className="mt-4 h-11 w-56 rounded-full" />
						<Block className="mt-7 h-13" />
						<Block className="mt-17 h-64" />
					</>
				) : (
					<>
						{!title && <Block className="h-9 w-3/5 max-w-sm" />}
						<div className="mt-8 grid gap-3 md:grid-cols-2">
							<Block className="h-44" />
							<Block className="h-44" />
							<Block className="h-44" />
						</div>
					</>
				)}
			</div>
		</div>
	);
}
