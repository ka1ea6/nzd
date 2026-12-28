import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { API_URL } from "@/lib/env";
import { TRPCReactProvider } from "@/lib/trpc/client";
import "./globals.css";

const sans = Bricolage_Grotesque({
	subsets: ["latin"],
	variable: "--font-bricolage",
});

export const metadata: Metadata = {
	// For the full address of the picture in link previews. Once deployed, the API is on this same domain.
	metadataBase:
		process.env.NODE_ENV === "production" ? new URL(API_URL) : undefined,
	title: { default: "No Zero Days", template: "%s | No Zero Days" },
	description: "Take one step forward every day, whatever your goal is.",
	openGraph: { siteName: "No Zero Days", type: "website" },
};

/** Up to the screen's edges, so the bar at the bottom fills in behind the home indicator. */
export const viewport: Viewport = { viewportFit: "cover" };

export default function RootLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<html lang="en" className={sans.variable}>
			<body className="min-h-dvh">
				{/* Chrome can offer to install before React has loaded, so this can't wait for it. */}
				<script>
					{
						"onbeforeinstallprompt = function (e) { e.preventDefault(); installer = e }"
					}
				</script>
				<TRPCReactProvider>{children}</TRPCReactProvider>
				<Toaster
					theme="light"
					position="bottom-center"
					offset={{ bottom: "calc(1.5rem + var(--tabs))" }}
					mobileOffset={{ bottom: "calc(1rem + var(--tabs))" }}
				/>
			</body>
		</html>
	);
}
