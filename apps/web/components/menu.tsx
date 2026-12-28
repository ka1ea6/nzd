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
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";

/** `within` is every address that belongs to the page, for the tab that stays lit on them. */
export const pages = [
	{
		href: "/app",
		name: "Today",
		Icon: CalendarCheckIcon,
		within: /^\/app(\/(day|area|habit)\/|$)/,
	},
	{
		href: "/app/progress",
		name: "Your progress",
		tab: "Progress",
		Icon: ChartColumnIcon,
		within: /^\/app\/progress/,
	},
	{
		href: "/app/challenges",
		name: "Challenges",
		Icon: TrophyIcon,
		within: /^(\/app)?\/challenges/,
	},
	{
		href: "/app/shared",
		name: "Shared",
		Icon: UsersIcon,
		within: /^\/(app\/shared|s\/)/,
	},
	{
		href: "/app/settings",
		name: "Settings",
		Icon: SettingsIcon,
		within: /^\/app\/settings/,
	},
];

/** The tab's icon. It lights up on tap, without waiting for the page. */
function TabIcon({ children }: { children: React.ReactNode }) {
	const { pending } = useLinkStatus();
	return (
		<span
			data-pending={pending || undefined}
			className="relative grid h-7 w-13 place-items-center rounded-full transition-colors duration-200 group-aria-[current]:not-group-has-data-pending/tabs:bg-foreground group-aria-[current]:not-group-has-data-pending/tabs:text-white data-pending:bg-foreground data-pending:text-white motion-reduce:transition-none"
		>
			{children}
		</span>
	);
}

/** The app's pages on a phone, in a bar at the bottom like an app's. */
export function Tabs({ invites }: { invites: number }) {
	const path = usePathname();
	return (
		<nav
			aria-label="Pages"
			className="tabs group/tabs fixed inset-x-0 bottom-0 z-40 flex h-(--tabs) border-t bg-background px-1 pb-[env(safe-area-inset-bottom)] sm:hidden"
		>
			{pages.map(({ href, name, tab = name, Icon, within }) => (
				<Link
					key={href}
					href={href}
					aria-current={
						path === href ? "page" : within.test(path) ? "true" : undefined
					}
					className="group flex min-w-0 flex-1 touch-manipulation select-none flex-col items-center justify-center gap-1 rounded-xl font-medium text-muted-foreground text-xs leading-none no-underline -outline-offset-4 [-webkit-tap-highlight-color:transparent] aria-[current]:font-semibold aria-[current]:text-foreground"
				>
					<TabIcon>
						<Icon className="size-5" />
						{href === "/app/challenges" && invites > 0 && (
							<span className="absolute -top-1 right-0.5 min-w-4.5 rounded-full bg-destructive px-1 text-center font-semibold text-white text-xs leading-4.5 ring-2 ring-background">
								{invites}
								<span className="sr-only"> new</span>
							</span>
						)}
					</TabIcon>
					{tab}
				</Link>
			))}
		</nav>
	);
}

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
