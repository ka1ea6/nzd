"use client";

import { PlayIcon, Share2Icon } from "lucide-react";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Pills } from "@/components/fields";
import { copyLink } from "@/components/people";
import { Button } from "@/components/ui/button";
import { HEX, tint } from "@/lib/colors";
import { PARTS, type Part } from "@/lib/how-to";

const VIDEOS = ["In 2 minutes", "Tap by tap"] as const;
const videoClass =
	"mx-auto aspect-9/16 w-[min(100%,24rem,42dvh)] rounded-2xl md:w-[min(100%,37dvh)]";

/** "4:10" */
const clock = (seconds: number) =>
	`${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** AV1 is a third smaller, and sharper. Phones that can't play it take the other one. */
function Sources({ name, start }: { name: string; start?: number }) {
	const at = start ? `#t=${start}` : "";
	return (
		<>
			<source
				src={`/videos/${name}.av1.mp4${at}`}
				type='video/mp4; codecs="av01.0.05M.08, mp4a.40.2"'
			/>
			<source src={`/videos/${name}.mp4${at}`} type="video/mp4" />
		</>
	);
}

/** The two videos, and the parts of the long one. The address follows the part, so it can be shared. */
export function HowTo({ part: first }: { part?: Part }) {
	/** None is the short video. */
	const [part, setPart] = useState(first);
	const short = useRef<HTMLVideoElement>(null);
	const long = useRef<HTMLVideoElement>(null);
	const path = part ? `/how-to?part=${part.id}` : "/how-to";

	const show = (next?: Part) => {
		// It has to be on the page before it can play, and phones only let it play during the tap.
		flushSync(() => setPart(next));
		window.history.replaceState(
			null,
			"",
			next ? `/how-to?part=${next.id}` : "/how-to",
		);
		(next ? short : long).current?.pause();
	};
	const watch = (next: Part) => {
		show(next);
		const video = long.current;
		if (!video) return;
		const seek = () => {
			video.currentTime = next.start;
		};
		if (video.readyState) seek();
		else video.addEventListener("loadedmetadata", seek, { once: true });
		// Turned down, or another part was picked first. The play button is still there.
		video.play().catch(() => {});
		video.parentElement?.scrollIntoView({
			block: "nearest",
			behavior: "smooth",
		});
	};
	const share = () => {
		if (!navigator.share) return copyLink(path);
		navigator
			.share({
				title: part
					? `${part.name} in No Zero Days`
					: "How to use No Zero Days",
				url: window.location.origin + path,
			})
			.catch((error) => {
				if (error.name !== "AbortError") copyLink(path); // they closed it
			});
	};

	return (
		<div className="mt-7 grid items-start gap-x-12 gap-y-9 md:grid-cols-[24rem_1fr]">
			<section aria-label="Videos" className="grid gap-4 md:sticky md:top-6">
				<div className="flex gap-4">
					<fieldset className="flex-1">
						<legend className="sr-only">Which video</legend>
						<Pills
							name="video"
							value={VIDEOS[part ? 1 : 0]}
							onChange={(name) =>
								show(name === VIDEOS[1] ? PARTS[0] : undefined)
							}
							options={VIDEOS}
						/>
					</fieldset>
					<Button
						onClick={share}
						aria-label={part ? "Share this part" : "Share"}
						variant="outline"
						className="rounded-full px-4"
					>
						<Share2Icon className="size-5" />
						Share
					</Button>
				</div>
				{/* The words are on the screen in both of them. */}
				{/* biome-ignore lint/a11y/useMediaCaption: they're part of the picture. */}
				<video
					ref={short}
					poster="/videos/short.jpg"
					aria-label="No Zero Days in 2 minutes"
					controls
					playsInline
					preload="none"
					hidden={!!part}
					className={videoClass}
				>
					<Sources name="short" />
				</video>
				{/* biome-ignore lint/a11y/useMediaCaption: they're part of the picture. */}
				<video
					ref={long}
					poster={first?.start ? undefined : "/videos/tap-by-tap.jpg"}
					aria-label="How to use No Zero Days, tap by tap"
					controls
					playsInline
					preload="metadata" // so a part starts soon after it's tapped
					hidden={!part}
					className={videoClass}
				>
					<Sources name="tap-by-tap" start={first?.start} />
				</video>
			</section>

			<section>
				<h2 className="mb-4">Jump to a part</h2>
				<ol className="grid gap-2 lg:grid-cols-2">
					{PARTS.map((p) => (
						<li key={p.id}>
							<button
								type="button"
								aria-current={p.id === part?.id ? "true" : undefined}
								onClick={() => watch(p)}
								className="flex min-h-14 w-full items-center gap-3 rounded-xl bg-(--c) px-4 py-2 text-left font-semibold leading-tight aria-[current]:bg-foreground aria-[current]:text-white"
								style={tint(HEX[p.color])}
							>
								<PlayIcon className="size-4 shrink-0 fill-current" />
								<span className="flex-1">{p.name}</span>
								<span className="font-normal text-sm">{clock(p.start)}</span>
							</button>
						</li>
					))}
				</ol>
			</section>
		</div>
	);
}
