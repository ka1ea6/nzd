import { GripVerticalIcon } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";

type Drag = {
	/** The list's items that can be moved, and where each was when it started. */
	items: HTMLElement[];
	boxes: DOMRect[];
	/** Where the finger and the list were. */
	y: number;
	top: number;
	/** The place it would land in now. */
	to: number;
};

const listTop = ([first]: HTMLElement[]) =>
	first?.parentElement?.getBoundingClientRect().top ?? 0;

const putBack = (items: HTMLElement[]) => {
	for (const { style } of items)
		style.translate = style.transition = style.zIndex = "";
};

/**
 * The handle that moves one item of a list, by dragging it or with the arrow keys. It goes inside
 * the item's own `<li>`, and isn't there when there's nothing to swap with.
 */
export function Grip<T>({
	name,
	list,
	at,
	onChange,
	className,
}: {
	name: string;
	list: T[];
	/** The item's place in the list, from 0. */
	at: number;
	onChange: (list: T[]) => void;
	className?: string;
}) {
	const grip = useRef<HTMLButtonElement>(null);
	const drag = useRef<Drag>(null);
	/** Items to put back once the list comes in its new order, so nothing jumps in between. */
	const landed = useRef<HTMLElement[]>(null);
	useLayoutEffect(() => {
		if (!landed.current) return;
		putBack(landed.current);
		landed.current = null;
		grip.current?.scrollIntoView({ block: "nearest" });
	});
	if (list.length < 2) return null;

	const moveTo = (to: number, items: HTMLElement[]) => {
		const [one] = list.slice(at, at + 1);
		if (one === undefined || to === at || to < 0 || to >= list.length)
			return putBack(items);
		landed.current = items;
		onChange(list.toSpliced(at, 1).toSpliced(to, 0, one));
	};
	return (
		<button
			ref={grip}
			type="button"
			aria-label={`Move ${name}, ${at + 1} of ${list.length}`}
			aria-keyshortcuts="ArrowUp ArrowDown"
			// Otherwise dragging it down would close the drawer it's in.
			data-base-ui-swipe-ignore=""
			data-grip=""
			onKeyDown={(event) => {
				const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
				if (!by) return;
				event.preventDefault();
				if (!drag.current) moveTo(at + by, []);
			}}
			onPointerDown={(event) => {
				if (event.button || drag.current) return;
				const siblings = event.currentTarget.closest("li")?.parentElement;
				const items = [...(siblings?.children ?? [])].filter(
					(item) => item instanceof HTMLElement,
				);
				const movable = items.filter((i) => i.querySelector("[data-grip]"));
				event.currentTarget.setPointerCapture(event.pointerId);
				drag.current = {
					items: movable,
					boxes: movable.map((item) => item.getBoundingClientRect()),
					y: event.clientY,
					top: listTop(movable),
					to: at,
				};
			}}
			onPointerMove={(event) => {
				const now = drag.current;
				const [box, first, last] = [
					now?.boxes[at],
					now?.boxes[0],
					now?.boxes.at(-1),
				];
				if (!now || !box || !first || !last) return;
				// The list may have scrolled since, and it can't be dragged out of it.
				const by = Math.min(
					last.bottom - box.bottom,
					Math.max(
						first.top - box.top,
						event.clientY - now.y + now.top - listTop(now.items),
					),
				);
				const middle = ({ top, height }: DOMRect) => top + height / 2;
				const passed = now.boxes.map((other, i) =>
					i > at
						? box.bottom + by > middle(other)
						: i < at && box.top + by < middle(other),
				);
				const count = passed.filter(Boolean).length;
				now.to = by > 0 ? at + count : at - count;
				// What it passes makes room for it, with the gap there is between any two.
				const gap = (now.boxes[1]?.top ?? 0) - first.bottom;
				const room = (box.height + gap) * (by > 0 ? -1 : 1);
				const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
				for (const [i, { style }] of now.items.entries()) {
					style.translate = `0 ${i === at ? by : passed[i] ? room : 0}px`;
					style.zIndex = i === at ? "1" : "";
					style.transition = i === at || isStill ? "none" : "translate 150ms";
				}
				// ponytail: at the edge it only scrolls while the finger moves; add a timer if lists get long.
				event.currentTarget.scrollIntoView({ block: "nearest" });
			}}
			onPointerUp={() => {
				const now = drag.current;
				drag.current = null;
				if (now) moveTo(now.to, now.items);
			}}
			onPointerCancel={() => {
				if (drag.current) putBack(drag.current.items);
				drag.current = null;
			}}
			className={cn(
				"grid h-11 w-8 shrink-0 cursor-grab! touch-none select-none scroll-mt-6 scroll-mb-[calc(var(--tabs)+1.5rem)] place-items-center rounded-full text-(--soft) active:cursor-grabbing!",
				className,
			)}
		>
			<GripVerticalIcon className="size-4.5" />
		</button>
	);
}
