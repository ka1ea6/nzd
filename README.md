# No Zero Days

Track your habits, and do at least one thing a day. Next.js 16 + shadcn/ui on the front, Express 5 + tRPC 11 on the back, Drizzle on Postgres, and Better Auth for accounts. Same layout as `yo-village`.

```
apps/api      Express + tRPC + Better Auth                               :4200
apps/web      Next.js App Router + shadcn/ui + TanStack Query            :3200
packages/db   Drizzle schema, migrations, and the day and streak rules
compose.yml   Postgres for local development                             :5436
```

## Getting started

Needs Bun, Docker and Node 24 (`fnm use` reads `.node-version`). The API has no build step: Node runs its TypeScript directly, which is why imports in `apps/api` and `packages/db` end in `.ts`.

```sh
bun install
bun db:up                                    # start Postgres in Docker
cp apps/api/.env.example apps/api/.env       # then set BETTER_AUTH_SECRET (openssl rand -base64 32)
cp apps/web/.env.example apps/web/.env.local
bun run --cwd apps/api push:keys               # optional: paste into apps/api/.env for reminders
bun db:migrate
bun dev                                      # http://localhost:3200
```

| Command                                   | What it does                                                                  |
| ----------------------------------------- | ----------------------------------------------------------------------------- |
| `bun run test`                            | Streak rules, then the API against the local database with throwaway accounts |
| `bun typecheck`, `bun lint`, `bun format` | Types and Biome                                                               |
| `bun db:generate`, `bun db:migrate`       | Write a migration after changing the schema, then apply it                    |

## The rules

All of them live in `packages/db/src/rules.ts`, which the web app and the API share. Nothing derived is stored: the API sends the whole history and the browser works out every count and streak.

- **Zero day:** a day with no habit ticked and no one-off written down. Slips and step backs don't count, and neither does a clean day. A habit is one thing however often it's ticked, so 8 glasses of water is one, and so is the first.
- **The day's counter:** steps forward minus steps back. A habit moves it by its weight (1 to 5) once a day, however often it's logged: forward when you do it, back when you slip or use up some of a limit. A one-off is 1, and a step back takes 1 off. It can go below zero, and never decides whether the day was a zero. Changing a weight changes past days too.
- **Current run:** days in a row that weren't zero. An unfinished today doesn't break it.
- **Keep doing:** a target per day, week, month or year, ticked at most once a day unless the target is several a day. The streak is periods in a row that hit the target. An unfinished period never breaks it. Weeks start on Monday.
- **Badges:** at 3, 7, 14, 30, 60, 100, 200, 365, 500 and 1000 days without a zero, for the current run. The flame by the date on Today opens them.
- **Flames** on Today: the streak of each area and habit. One is lit once this day, week, month or year is safe, and an outline while it still needs something.
- **Stop doing, not at all:** the streak is days since the last slip.
- **Stop doing, at most N:** the streak is finished periods in a row within the limit. Going over ends it at once.
- **Pauses** (keep doing only): a paused day excuses a miss only if ticking it would have hit the target, so a week off covers a missed week but not a whole year. Excused periods neither count nor break the streak.
- **Ethiopian calendar** (Settings, per device): only changes how dates are shown. Days are stored as Gregorian dates, and monthly and yearly habits still count by Gregorian month and year.
- **Your progress** (`/app/progress`): steps by area and how often each habit hit its target, over the last 7 days, 4 weeks, 12 weeks or 12 months (13 in the Ethiopian calendar). “Up from” compares with the same number of days just before. An unfinished day, week or month isn’t counted as a miss.
- **At risk:** a weekly, monthly or yearly habit that can afford to miss at most one more day. It moves to the top of its area.
- **Areas:** you add your own, each with a colour. The streak is days in a row with something done, whether a habit or a one-off. Today never breaks it before it’s over.
- **Plans:** a one-off that isn't done yet, for today or later. It counts for nothing until it's ticked, when it becomes a one-off on that day. Unticking that opens the plan again. One that isn't done stays on today's list until it's done or removed. One that repeats (every day, week or month) moves to its next time when it's ticked or skipped, and missed ones don't pile up. What was done stays behind as a plan of its own, just for that time. Unlike a habit it has no target or streak. One can only be ticked once its day comes; before that, one that's just once can be moved to today, or ticked if all its steps are done. Days to come open from the week under today’s date, or the calendar above it, to plan on them. That calendar also shows how each day so far went.
- **A plan's steps:** up to 20, each with a day of its own, and a time on it, if the plan is just once. The time is only shown; nothing is sent at that time. A plan shows up on Today, and on the days to come, as soon as one of its steps does, and stays for the day once a step of it is done. Ticking a step makes it a one-off on that day, the same as reaching a milestone, and unticking it opens it again. The plan itself is ticked separately. With "Count every step" off, ticked steps aren't one-offs, so only the whole plan counts, once it's ticked. Changing that later also changes the steps already ticked.
- **Plans in an area:** a plan is one card with its steps on a trail, not a line for each step. It's in its area's folder on Today while it's up, on every day a step of it was done, and on the day it was finished, and the same way in "Everything done" on the area's page. One that repeats starts its steps over each time it comes round.
- **Goals:** where you are now, a finish line, and the milestones between them, in an area. One that never ends has a name instead of a finish line, and gets new milestones as it goes. The app offers one milestone at a time, on Today and on the area's page. Reaching one makes a one-off on that day, and unchecking it, or removing that one-off, opens it again. Until then it counts for nothing, and nothing happens if the date you're aiming for passes. The finish line is the last milestone, so a goal is done when that's reached.
- **Moving things:** the dots beside a step, a milestone or a goal drag it to another place, and the arrow keys do the same (`apps/web/components/grip.tsx`). Steps and milestones are saved with their form, goals right away. The finish line and finished goals can't be moved. A new goal goes last.
- **An area's page** (`/app/area/<id>`, or `none` for Everything else): its streak and last 12 weeks, goals, plans, habits, and everything done in it, week by week. A one-off, or a finished plan, shows the time it was logged, unless it was filled in on a later day.
- **Changing a schedule** sets `habit.since`, and streaks ignore everything before it.
- **Step backs** (`setback`): something that set you back and isn't a habit, with a note on what set it off. One takes 1 off its day, never breaks a streak, and is never sent to anyone else, so what others see of a shared area can add up to more.
- **Changing what was written down:** in an area's folder, tapping a one-off or a step back edits its words, how long it took, its note and area, and whether it was a step forward or back. Its circle unticks it: it counts for nothing then, but stays there for a day to tick again, with an X to remove it sooner. The API clears out older ones every hour. One from a plan or a milestone opens that again instead.
- **Notes:** optional, up to 500 characters, on as many lines as they like. A habit gets one per day from the small pencil by its name once it's ticked, and its page lists them. Unticking takes the note and the time with it, with an Undo. A one-off gets one by tapping its words. For slips and step backs, the note is what set it off.
- **How long it took:** optional, in the same form as the note, up to a day. The bar goes to 3 hours in steps of 5 minutes, and stretches to 6, 12 and then 24 when it's let go of at the end. Any length can be typed too. A habit has one length per day, however often it's counted; slips, plans and milestones have none. It never changes steps or streaks. An area's page adds up its habits and one-offs, without the step backs, and a habit's page adds up its own.
- **Removing a habit** asks what happens to its history. Stopping only archives it, so past days keep it and it can come back. Deleting takes everything logged for it too, which can turn past days into zeros, and leaves any challenge it was for.

Days are plain dates in the person's own timezone, which the browser keeps in a `tz` cookie.

## Sharing

An area or a habit can be shared with people by username, and with anyone who has its link (`apps/api/src/trpc/routers/shares.ts`). Both open the same read-only page, `/s/<id>`.

- An area brings its habits, streaks and one-offs. A habit brings only itself.
- Plans, their steps, goals, step backs and notes on habits, slips and one-offs are never sent to anyone else. A milestone that was reached is a one-off, so it comes with its area. What time a one-off was logged, and how long anything took, stay private too.
- Turning a link off kills it for good; turning it on again makes a new one.
- What someone isn't allowed to see answers "not found", the same as if it didn't exist.

## Challenges

Something to do or avoid together for 1 to 366 days, either invite only or open to everyone, signed out visitors included (`apps/api/src/trpc/routers/challenges.ts`).

- Whoever starts one is in it from the start.
- Joining, or starting one, makes a habit in the person's own tracker, or uses one they already have. Their score is worked out from what they log there, so nothing is ticked twice. Until it ends they can link it to another habit that fits, from Details on its page, and the score becomes that one’s.
- The score is days that count: a day that hit the target, up to N days a week, or a clean day once it's over. Weeks run from the challenge's first day. Equal scores share a place.
- Others see usernames and which days counted, never the amounts, the notes on habits or anything outside the dates.
- Whoever's in it can add notes with up to 4 pictures while it runs, for everyone who can see the challenge. That's anyone at all when it's open. They go when the person leaves, and whoever made the challenge can take any of them down.
- Pictures (`apps/api/src/pictures.ts`) upload as soon as they're picked. The browser first redraws each one as a JPEG of at most 2 MB, which also drops where it was taken. `/api/pictures/<id>` checks who's asking.
- With the four `R2_` variables set, pictures go to a private Cloudflare R2 bucket and the API sends them back. Without them they go to `apps/api/uploads`, a volume on the VPS. Ones already there keep being served from it. A picture that was never shared, or whose note is gone, is deleted after a day.
- It runs on honesty: past days can be filled in, as everywhere else in the app.
- Leaving, or deleting the challenge, keeps everyone's habit and history.

## Saving

Every change to what's tracked shows at once and is saved behind it. `apps/web/lib/changes.ts` says what each one does to the data, and `useTracked` puts the ones still being saved on top of what the server last sent. They're saved one at a time, in order. One that fails drops out again, and if the server couldn't be reached it can be sent again from the message. The browser picks the ids of what it adds, so something can be ticked or undone before it's saved. A new kind of change needs its function there, and it must be safe to apply twice.

## Changing pages

A tap changes the page at once. `loading.tsx` shows its outline (`apps/web/components/loading.tsx`), which Next loads ahead, only in production.

Most pages in `/app` export `unstable_dynamicStaleTime`, so for 5 minutes the browser goes back to them without the outline. That's only right for a page whose data all comes from queries, which show the newest they have and load again behind it. Settings, a challenge's own page and `/s/<id>` are built on the server, so they always load again. `router.refresh()` makes the browser forget every page it kept.

## Live updates

Pages that show other people's things load again by themselves when one of those changes: a challenge, something shared, the lists of both, and Today. Each stays connected to `/trpc/live` with Socket.IO while it's in view (`apps/web/components/live.tsx`, `apps/api/src/live.ts`), and catches up when it comes back into view or the connection returns.

- It starts over plain HTTP (long polling) and moves to a WebSocket if the network lets it, so it works where those are blocked.
- A message only says that something changed, never what. The page then asks the API as usual, which is where what someone may see is checked.
- Every change made through tRPC is announced from one place, `protectedProcedure`. `apps/api/src/trpc/announce.ts` works out who sees it, so a new kind of change that others can see belongs there.
- Open pages are kept in memory, so this needs the API to stay a single process.

## Notifications

Web push, sent by the API (`apps/api/src/push.ts`) to each device someone turned them on for.

**Evening reminder:** every minute, one query claims each person whose time has come and whose day, in their timezone, is still a zero. Each person hears at most once a day. If something was planned, it names it.

**Challenges:** everyone in one hears when someone joins, leaves, adds a note or pictures, or deletes it, except whoever did it. Whoever is invited or taken out hears of that. Ticks are never sent, and neither is anything about a challenge that's over. The bell on a challenge's page mutes it for that person on all their devices, and Settings turns all of them on or off for one device. Turning on the reminder brings these along. Joining, leaving or inviting over and over is only sent 3 times an hour. That's counted in memory, so it needs the API to stay a single process.

It needs a VAPID key pair in `apps/api/.env`: run `bun run --cwd apps/api push:keys` once and keep it, because new keys end everyone's notifications. Without keys the app says they aren't set up. Browsers only allow notifications on `localhost` or over HTTPS, and iPhones only after the app is added to the home screen.

## Installing it

"Install the app" on the landing page and at the foot of every signed-in page opens the browser's own install prompt, or says how to do it where there isn't one (`apps/web/components/install.tsx`). Like notifications, installing needs `localhost` or HTTPS. Nothing is cached, so the installed app still needs a connection.

## The how-to page

`/how-to` has two videos that anyone can open: a short one, and one that goes tap by tap. `/how-to?part=goal` opens the long one at a part, and Share sends whichever is open. A chat shows `app/(site)/(open)/how-to/opengraph-image.jpg` with the link.

The videos are made outside this repo. `apps/web/public/videos` has 720p copies, small enough to come with the site. Each is there twice: AV1, which is a third smaller and sharper, and H.264 for phones that can't play that. When the long one is made again, copy its chapters' times to `apps/web/lib/how-to.ts`, plus half a second so each part has slid in.

## Accounts

A username and a password. Better Auth needs an email, so `apps/api/src/auth.ts` gives each account a placeholder nobody reads.

- **Adding an email** (Settings) asks for the password, and saves it only once the link sent to it is opened. It's used for nothing but getting back in, and nobody else sees it.
- **Forgot your password?** sends a link that works once, for an hour, and names the account. Using it logs the account out everywhere. The page says the same thing whether or not the email has an account. Someone without an email can't reset their password.
- **Mail** (`apps/api/src/mail.ts`) goes through Resend with `RESEND_API_KEY` and `MAIL_FROM`. Without them, development prints it in the API's terminal, and a live site doesn't offer to add an email.

## Analytics

PostHog, only when the site is built with `NEXT_PUBLIC_POSTHOG_KEY`. It gets usernames, which pages are opened, clicks, "signed up", "logged in", the name of each change that's saved (`habits.mark`, `plans.add`), and screen recordings, once those are turned on in the PostHog project.

It never gets an email or anything people write. `apps/web/lib/scrub.ts` has the list of the app's own words, and any other text, label or input shows as asterisks, in recordings and clicks alike. A new button reads as asterisks until its words are added there. Pictures are blanked out, and page titles and the secrets in links are removed. Requests go through `/ingest` on our own domain, and `apps/web/proxy.ts` takes the login cookie off them.

## Deploying

Every push to `main` runs `.github/workflows/deploy.yml`. It copies the code to the VPS, builds the images there (`docker/`), backs up Postgres, runs the migrations, restarts and checks that the site answers. The containers listen on `127.0.0.1:5400` (API) and `127.0.0.1:5402` (web), and the VPS's own Caddy puts them on one domain, so the web app and the API share cookies without any extra setup.

Once, before the first push:

1. **DNS:** an `A` record for `nzd.ka1ea6.space` with the VPS's address.
2. **Caddy:** add the block from `Caddyfile` to the VPS's Caddy config, then `caddy reload`.
3. **GitHub, Settings, Environments, `production`:**
   - Variables: `VPS_HOST`, `VPS_PORT` (22 if unset), `VPS_USER`, `DEPLOY_PATH` (a folder of its own, such as `/srv/nzd`: the deploy deletes anything in it that isn't in the repo), `WEB_DOMAIN`.
   - Secrets for the VPS: `VPS_SSH_PRIVATE_KEY`, `VPS_KNOWN_HOSTS`, `VPS_PASSWORD`.
   - Secrets for the app, new ones rather than those in `apps/api/.env`: `POSTGRES_PASSWORD` and `BETTER_AUTH_SECRET` (`openssl rand -base64 32` for each), `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` (`bun run --cwd apps/api push:keys`).
   - Optional, for pictures: a private R2 bucket and an API token with Object Read & Write on that bucket only. Variables `R2_ACCOUNT_ID` and `R2_BUCKET`, secrets `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`.
   - Optional, for emails: a domain verified at Resend and an API key with sending access only. Variable `MAIL_FROM`, such as `No Zero Days <hello@nzd.ka1ea6.space>`, and secret `RESEND_API_KEY`.
   - Optional, for analytics: variables `POSTHOG_PROJECT_TOKEN` (it starts with `phc_` and is public) and, outside the US, `POSTHOG_HOST` (`https://eu.i.posthog.com`).

Keep the first four app secrets. Postgres only reads its password the first time it starts, a new auth secret logs everyone out, and new push keys end everyone's notifications.

**Rolling back:** on the VPS, `docker tag nzd-api:<old-sha> nzd-api:latest`, the same for `nzd-web`, then `docker compose --env-file .env.production -f compose.production.yml up -d --no-deps api web`. That doesn't undo a migration.

**Backups:** each deploy saves the database first, to `backups/pre-<sha>.sql.gz` on the VPS, and keeps the last 7. Nothing is saved between deploys or copied off the VPS. Pictures aren't in it.
