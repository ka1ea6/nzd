import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	poweredByHeader: false,
	output: "standalone", // docker/web.Dockerfile runs what this builds
	// Only the pure `@nzd/db/rules` module is imported in the browser.
	transpilePackages: ["@nzd/db"],
	skipTrailingSlashRedirect: true, // PostHog's paths end in "/"
};

export default nextConfig;
