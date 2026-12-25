import type { Metadata } from "next";
import { ResetForm } from "@/components/reset-form";

export const metadata: Metadata = {
	title: "Pick a new password",
	// The link has the token in it.
	referrer: "no-referrer",
};

export default async function ResetPasswordPage({
	searchParams,
}: {
	searchParams: Promise<{ token?: string | string[] }>;
}) {
	const { token } = await searchParams;
	return <ResetForm token={String(token ?? "")} />;
}
