import type { Metadata } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TRPCReactProvider } from "@/lib/trpc/client";
import "./globals.css";

const sans = Bricolage_Grotesque({
	subsets: ["latin"],
	variable: "--font-bricolage",
});

export const metadata: Metadata = {
	title: { default: "No Zero Days", template: "%s | No Zero Days" },
	description: "Take one step forward every day, whatever your goal is.",
};

export default function RootLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<html lang="en" className={sans.variable}>
			<body className="min-h-dvh px-4 pb-20 sm:px-8">
				{/* Chrome can offer to install before React has loaded, so this can't wait for it. */}
				<script>
					{
						"onbeforeinstallprompt = function (e) { e.preventDefault(); installer = e }"
					}
				</script>
				<TRPCReactProvider>{children}</TRPCReactProvider>
				<Toaster theme="light" position="bottom-center" />
			</body>
		</html>
	);
}
