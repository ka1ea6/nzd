import type { Metadata } from "next";
import { CalendarSetting } from "@/components/calendar-setting";
import { EmailSetting } from "@/components/email-setting";
import {
	ChallengeNews,
	ReminderSettings,
} from "@/components/reminder-settings";
import { SignOut } from "@/components/sign-out";
import { TestNotification } from "@/components/test-notification";
import { HEX, tint } from "@/lib/colors";
import { getDays, getMe } from "@/lib/me";
import { getQueryClient, HydrateClient, trpc } from "@/lib/trpc/server";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
	const me = await getMe();
	const { today } = await getDays();
	await getQueryClient().fetchQuery(trpc.reminders.get.queryOptions());
	return (
		<div className="max-w-lg pt-4 sm:pt-8">
			<h1>Settings</h1>
			<div className="tile mt-7 p-6! sm:p-8!" style={tint(HEX.purple)}>
				<h2 className="text-3xl!">Evening reminder</h2>
				<p className="mt-3 text-lg">
					A notification, only on days that are still a zero by then.
				</p>
				<HydrateClient>
					<ReminderSettings />
					<TestNotification />
				</HydrateClient>
			</div>
			<div className="tile mt-4 p-6! sm:p-8!" style={tint(HEX.orange)}>
				<h2 className="text-3xl!">Challenges</h2>
				<p className="mt-3 text-lg">
					A notification when someone invites you, or when anyone joins, leaves
					or adds a note in a challenge you’re in. To mute just one, use the
					bell on its page.
				</p>
				<HydrateClient>
					<ChallengeNews />
				</HydrateClient>
			</div>
			<div className="tile mt-4 p-6! sm:p-8!" style={tint(HEX.green)}>
				<h2 className="mb-5 text-3xl!">Calendar</h2>
				<CalendarSetting today={today} />
			</div>
			{(me.canMail || me.email) && (
				<div className="tile mt-4 p-6! sm:p-8!" style={tint(HEX.blue)}>
					<h2 className="text-3xl!">Email</h2>
					<EmailSetting email={me.email} canMail={me.canMail} />
				</div>
			)}
			<div className="mt-9 flex items-center justify-between gap-4">
				<p className="wrap-anywhere">
					Logged in as <b>{me.name}</b>
				</p>
				<SignOut />
			</div>
		</div>
	);
}
