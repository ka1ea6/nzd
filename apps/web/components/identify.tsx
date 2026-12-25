"use client";

import { useEffect } from "react";
import { identify } from "@/lib/analytics";

export function Identify({ id, username }: { id: string; username: string }) {
	useEffect(() => identify(id, username), [id, username]);
	return null;
}
