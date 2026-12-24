import Link from "next/link";
import { Header } from "@/components/header";
import { HEX, tint } from "@/lib/colors";

export default function AuthLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<>
			<Header>
				<Link href="/sign-in">Log in</Link>
				<Link href="/sign-up">Sign up</Link>
			</Header>
			<main
				className="tile mx-auto mt-6 max-w-md p-6! sm:mt-14 sm:p-8!"
				style={tint(HEX.yellow)}
			>
				{children}
			</main>
		</>
	);
}
