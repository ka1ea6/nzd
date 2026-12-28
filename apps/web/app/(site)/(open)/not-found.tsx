import Link from "next/link";
import { findMe } from "@/lib/me";

export default async function NotFound() {
	return (
		<>
			<h1>There’s nothing to see here.</h1>
			<p className="mt-3 text-lg text-muted-foreground">
				The link may have been turned off, or it’s only for people who were
				added.
				{!(await findMe()) && (
					<>
						{" "}
						If that’s you, <Link href="/sign-in">log in</Link> first.
					</>
				)}
			</p>
		</>
	);
}
