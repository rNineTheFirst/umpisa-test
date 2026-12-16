# AI Usage Disclosure

The exam allowed AI tools, provided I disclose where and how I used them.
This file records that.

## Tool used

- **Claude Code** (Anthropic), run as a VS Code extension.

## How prompts are recorded

I logged every prompt I gave the AI, word for word and with a timestamp, on my
own machine. The log isn't in this repo because it contains private
correspondence, but I can share it on request.

## Change in how AI was used (from 2026-12-16)

Up to 2026-12-16 I wrote the code myself, with the AI explaining and guiding.
From then on, the AI writes the code feature by feature, following my plan in
`PLANNING.md`. It asks me for every decision and makes none itself. I made this
change because the time given was short compared with the size of the project.

## Where AI was used

| Area | What the AI did | What I did |
|------|-----------------|------------|
| Tooling | Wrote the local prompt-logging script, a script that reminds the AI of my rules on every prompt (no ideas unless asked, no unverified claims), and this disclosure file | Asked for them, wrote the rules, reviewed them |
| README | Wrote a template with placeholders, filled in only the commands that already work | Fills in and edits the content |
| Planning | Gave feedback on the app idea against the exam requirements, asked questions to find gaps, checked facts in the official docs, and wrote my decisions into `PLANNING.md` | Came up with the app idea (a blog with comments and reactions) and made every design and scope decision |
| Frontend setup and login | Read the `@rnine/ninesync` package files and the React Router docs, reported setup steps and component props, recorded decisions in `PLANNING.md` | Chose the UI library (my own `@rnine/ninesync`), React Router, the `/login` route and username login; writes the code |
| Backend planning | Read the OWASP password storage guidance and the NestJS authentication, hashing, session and cookie docs, and explained them; suggested the auth endpoint list (paths, payloads, responses) when I asked for suggestions; drafted the database schema's column types, lengths and defaults from my column list; recorded decisions in `PLANNING.md` | Chose `mysql2`, the `/api/account` endpoint design, sessions, the password hasher, where the database runs and the order of work; writes the backend code |
| Login feature (rush mode) | Asked me for each decision, with the choices listed; wrote `.env.sample`, `db/schema.sql` and the Root account script (`scripts/db-root.ts`, `npm run db:root`); installed `@nestjs/config`, `class-validator` and `class-transformer`; wrote the backend for `POST /api/auth/login`, `GET /api/auth/me` and `PATCH /api/account/password` (database, auth and account modules, MySQL session store, cookie provider, DTOs, `main.ts` setup) and smoke-tested it; wrote the frontend login, change-password and feed changes (axios client, auth context, form handling); approved the `@parcel/watcher` install script when I decided to; explained CSRF protection and `ValidationPipe` when I asked; reported problems it found (a type error in `db-tunnel.ts`, Root reset not ending sessions, `npm audit` warnings, an out-of-date `AGENTS.md`, expired sessions never deleted) and fixed them as I decided; recorded decisions in `PLANNING.md` | Made every decision: the env sample, how to deal with the `npm audit` warnings (override `minimatch`, remove `@nestjs/mau`), which endpoints come first, how the tables are created, `user_status` (`temp`, `normal`, `deleted`) replacing `is_temp` with no user deletes, Root's details and password source, the roles design (`users.role` ENUM plus a `roles` table with adjustable levels, permissions later), env variable naming by group, the module split and folders, `.env` loading, validation rules and options, response fields, error codes and messages, session lifetimes, ports, CORS, CSRF protection and validation; on the frontend: axios, where files go, where users go after login, how the feed knows the user is logged in, the feed text, how errors and sending show, and waiting for my own ninesync banner |

<!-- Add a row for each part of the exam as work goes on. -->
