import type { MetadataRoute } from "next";

/** Makes it installable, which iPhones need before they allow notifications. */
export default function manifest(): MetadataRoute.Manifest {
	return {
		name: "No Zero Days",
		short_name: "Zero Days",
		start_url: "/app",
		display: "standalone",
		background_color: "#ffffff",
		theme_color: "#ffffff",
		icons: [
			{ src: "/icon-192.png", sizes: "192x192", type: "image/png" },
			{ src: "/icon-512.png", sizes: "512x512", type: "image/png" },
			// Lets Android fill its own icon shape instead of framing ours.
			{
				src: "/icon-512.png",
				sizes: "512x512",
				type: "image/png",
				purpose: "maskable",
			},
		],
	};
}
