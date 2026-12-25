"use client";

import { Menu as Base } from "@base-ui/react/menu";
import {
	CalendarCheckIcon,
	ChartColumnIcon,
	ChevronDownIcon,
	SettingsIcon,
	TrophyIcon,
	UsersIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";

const pages = [
	{ href: "/app", name: "Today", Icon: CalendarCheckIcon },
	{ href: "/app/progress", name: "Your progress", Icon: ChartColumnIcon },
	{ href: "/app/challenges", name: "Challenges", Icon: TrophyIcon },
	{ href: "/app/shared", name: "Shared", Icon: UsersIcon },
	{ href: "/app/settings", name: "Settings", Icon: SettingsIcon },
];

/** The app's pages, in a list that opens down. */
export function Menu({ invites }: { invites: number }) {
	const path = usePathname();
	const count = (
		<span className="min-w-5 rounded-full bg-foreground px-1.5 text-center font-semibold text-sm text-white">
			{invites}
			<span className="sr-only"> new</span>
		</span>
	);
	return (
		<Base.Root modal={false}>
			<Base.Trigger
				render={
					<Button variant="outline" className="group rounded-full px-4" />
				}
			>
				Menu
				{invites > 0 && count}
				<ChevronDownIcon className="transition-transform duration-200 group-data-popup-open:rotate-180 motion-reduce:transition-none" />
			</Base.Trigger>
			<Base.Portal>
				<Base.Positioner align="end" sideOffset={8} className="z-50">
					<Base.Popup className="w-60 origin-(--transform-origin) rounded-2xl bg-popover p-2 text-popover-foreground shadow-[0_12px_40px_rgb(23_26_43/0.18)] outline-none transition duration-150 data-ending-style:-translate-y-1 data-starting-style:-translate-y-1 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none">
						{pages.map(({ href, name, Icon }) => (
							<Base.LinkItem
								key={href}
								closeOnClick
								render={<Link href={href} />}
								aria-current={path === href ? "page" : undefined}
								className="flex min-h-12 items-center gap-3 rounded-xl px-3 font-semibold outline-none aria-[current=page]:bg-foreground aria-[current=page]:text-white data-highlighted:not-aria-[current=page]:bg-muted"
							>
								<Icon className="size-5" />
								<span className="flex-1">{name}</span>
								{name === "Challenges" && invites > 0 && count}
							</Base.LinkItem>
						))}
					</Base.Popup>
				</Base.Positioner>
			</Base.Portal>
		</Base.Root>
	);
}
