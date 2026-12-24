// Inlined at build time, so it must be read with this exact property access.
const apiUrl = process.env.NEXT_PUBLIC_API_URL;
if (!apiUrl) throw new Error("NEXT_PUBLIC_API_URL is not set");

export const API_URL = apiUrl.replace(/\/$/, "");
