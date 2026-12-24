import { SiteHeader } from "@/components/header";

/** Pages that work without an account, when what's on them is public. */
export default function OpenLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<>
			<SiteHeader />
			<main className="mx-auto max-w-5xl pt-4 sm:pt-8">{children}</main>
		</>
	);
}
