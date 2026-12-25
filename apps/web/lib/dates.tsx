"use client";

import { createContext, use } from "react";
import { CALENDARS, type Calendar, type Dates } from "./format";

const CalendarContext = createContext<Calendar>("gregorian");

export function CalendarProvider({
	calendar,
	children,
}: {
	calendar: Calendar;
	children: React.ReactNode;
}) {
	return <CalendarContext value={calendar}>{children}</CalendarContext>;
}

export const useCalendar = () => use(CalendarContext);
/** Dates in the calendar the person picked. On the server it's `getDates` in me.ts. */
export const useDates = (): Dates => CALENDARS[useCalendar()];
