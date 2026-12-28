"use client";

import { Drawer } from "@base-ui/react/drawer";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

// Forms open in their own panel: a drawer on phones, a centered dialog on desktop (lg and up).

const desktopQuery = "(min-width: 1024px)";

// The native drawer curve: fast out, long settle.
const EASE = "ease-[cubic-bezier(0.32,0.72,0,1)]";

/**
 * A drawer that slides up from the bottom edge. It follows the finger: drag it down and let go
 * (or flick) to close, and the backdrop fades as it goes.
 */
function BottomSheet({
	open,
	onOpenChange,
	title,
	children,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	children: React.ReactNode;
}) {
	return (
		<Drawer.Root open={open} onOpenChange={onOpenChange}>
			<Drawer.Portal>
				<Drawer.Backdrop
					className={cn(
						"fixed inset-0 z-50 bg-[#171a2b]/50 opacity-[calc(1-var(--drawer-swipe-progress,0))] transition-opacity duration-500 data-ending-style:opacity-0 data-starting-style:opacity-0 data-swiping:duration-0 motion-reduce:transition-none",
						EASE,
					)}
				/>
				<Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center">
					<Drawer.Popup
						className={cn(
							// While it closes, a second tap can't send its form again.
							// Swipe movement while dragging; off-screen before opening and while closing.
							"w-full max-w-xl translate-y-(--drawer-swipe-movement-y) rounded-t-2xl bg-popover pb-[env(safe-area-inset-bottom)] text-popover-foreground shadow-lg outline-none ring-1 ring-foreground/10 transition-transform duration-[calc(500ms*var(--drawer-swipe-strength,1))] data-ending-style:translate-y-[calc(100%+2px)] data-starting-style:translate-y-[calc(100%+2px)] data-swiping:duration-0 data-closed:pointer-events-none data-swiping:select-none motion-reduce:transition-none",
							EASE,
						)}
					>
						<div className="mx-auto mt-2 h-1 w-9 rounded-full bg-border" />
						<Drawer.Title className="px-5 pt-4 pb-1 font-heading text-2xl">
							{title}
						</Drawer.Title>
						{children}
					</Drawer.Popup>
				</Drawer.Viewport>
			</Drawer.Portal>
		</Drawer.Root>
	);
}

const subscribe = (onChange: () => void) => {
	const query = window.matchMedia(desktopQuery);
	query.addEventListener("change", onChange);
	return () => query.removeEventListener("change", onChange);
};

const useIsDesktop = () =>
	useSyncExternalStore(
		subscribe,
		() => window.matchMedia(desktopQuery).matches,
		() => false,
	);

/** A form or task in its own panel: a drawer on phones, a centered dialog on desktop. */
export function Sheet({
	open,
	onOpenChange,
	title,
	children,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	children: React.ReactNode;
}) {
	const desktop = useIsDesktop();
	if (!desktop)
		return (
			<BottomSheet open={open} onOpenChange={onOpenChange} title={title}>
				<div className="max-h-[80dvh] overflow-y-auto px-5 pt-3 pb-5">
					{children}
				</div>
			</BottomSheet>
		);
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[90dvh] overflow-y-auto data-closed:pointer-events-none sm:max-w-md">
				<DialogTitle>{title}</DialogTitle>
				{children}
			</DialogContent>
		</Dialog>
	);
}

/** What a panel asks before something that can't be undone. */
export function Ask({
	action,
	disabled,
	onCancel,
	onConfirm,
	children,
}: {
	action: string;
	disabled?: boolean;
	onCancel: () => void;
	onConfirm: () => void;
	children: React.ReactNode;
}) {
	return (
		<div>
			<div className="wrap-anywhere text-lg leading-snug">{children}</div>
			<div className="mt-6 grid grid-cols-2 gap-2.5">
				<Button variant="outline" onClick={onCancel}>
					Cancel
				</Button>
				<Button disabled={disabled} onClick={onConfirm}>
					{action}
				</Button>
			</div>
		</div>
	);
}

/** A quiet button that asks first, in a panel of its own. */
export function AskButton({
	label,
	title,
	action,
	disabled,
	className,
	onConfirm,
	children,
}: {
	label: string;
	title: string;
	action: string;
	disabled?: boolean;
	className?: string;
	onConfirm: () => void;
	/** What happens if they go ahead. */
	children: React.ReactNode;
}) {
	const [open, setOpen] = useState(false);
	const close = () => setOpen(false);
	return (
		<>
			<Button
				variant="link"
				className={className}
				disabled={disabled}
				onClick={() => setOpen(true)}
			>
				{label}
			</Button>
			<Sheet open={open} onOpenChange={setOpen} title={title}>
				<Ask
					action={action}
					onCancel={close}
					onConfirm={() => {
						close();
						onConfirm();
					}}
				>
					{children}
				</Ask>
			</Sheet>
		</>
	);
}
