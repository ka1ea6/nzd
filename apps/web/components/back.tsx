import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";

/** The way back, above a page's title. */
export function Back({
	href = "/app",
	children = "Today",
}: {
	href?: string;
	children?: React.ReactNode;
}) {
	return (
		<Link
			href={href}
			className="group mt-2 inline-flex items-center gap-3 rounded-full pr-3 font-semibold"
		>
			<span className="grid size-11 place-items-center rounded-full bg-foreground/8 transition-colors group-hover:bg-foreground group-hover:text-white">
				<ArrowLeftIcon className="size-5 transition-transform group-hover:-translate-x-0.5 motion-reduce:transition-none" />
			</span>
			<span className="sr-only">Back to </span>
			{children}
		</Link>
	);
}
