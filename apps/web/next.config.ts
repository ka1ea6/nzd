import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	poweredByHeader: false,
	// Only the pure `@nzd/db/rules` module is imported in the browser.
	transpilePackages: ["@nzd/db"],
};

export default nextConfig;
