"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

declare global {
	interface Window {
		/** The browser's install prompt, kept by the script in the root layout. Works once. */
		installer?: Event & { prompt: () => Promise<unknown> };
	}
}

const steps = [
	["iPhone or iPad", "In Safari, tap Share, then Add to Home Screen."],
	["Android", "Open the browser menu, then tap Install or Add to Home screen."],
	["Computer", "In Chrome or Edge, use the install icon in the address bar."],
	["Mac with Safari", "Open the File menu, then choose Add to Dock."],
];

/** Installs the app where the browser can do it, and says how everywhere else. */
export function Install({
	className,
	...props
}: Pick<React.ComponentProps<typeof Button>, "variant"> & {
	className?: string;
}) {
	const [open, setOpen] = useState(false);
	return (
		<>
			<Button
				{...props}
				// Already installed: this is the app's own window.
				className={cn("[@media(display-mode:standalone)]:hidden", className)}
				onClick={() => {
					if (!window.installer) return setOpen(true);
					window.installer.prompt().catch(() => setOpen(true));
					window.installer = undefined;
				}}
			>
				Install the app
			</Button>
			<Dialog open={open} onOpenChange={setOpen}>
				<DialogContent className="sm:max-w-md">
					<DialogTitle>Install the app</DialogTitle>
					<dl className="grid gap-4">
						{steps.map(([device, how]) => (
							<div key={device}>
								<dt className="font-bold">{device}</dt>
								<dd>{how}</dd>
							</div>
						))}
					</dl>
				</DialogContent>
			</Dialog>
		</>
	);
}
