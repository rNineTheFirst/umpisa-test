# GeneSees

GeneSees is a developer blog where people write plain-text posts, comment, react
with six emojis and share links, and find posts through a Trending or Fresh feed.
Moderators, Admins and Root keep it tidy, and every change is recorded in an audit log.

Full Stack Developer exam submission: a React frontend (`umpisa-test-fe`) and
a NestJS API (`umpisa-test-be`) in one npm-workspaces monorepo (Turborepo).

---

## Quick start

### 1. Put the two env files in place

The env files hold the credentials, so they're sent separately, not in the repo.
Save them here (the `.env.sample` next to each shows the variable names):

| File | Needed for |
|------|------------|
| `umpisa-test-be/.env` | the API, the database tunnel and the demo passwords (always) |
| `umpisa-test-fe/.env` | the frontend when running without Docker (Option B) |

The database is hosted on my server. The app reaches it through a Cloudflare
tunnel that starts by itself; there's no database to install.

### 2. Start the app

**Option A: Docker (recommended).** Needs Docker Desktop (or Docker Engine with Compose) running.

```bash
docker compose up --build
```

The first build takes a few minutes. Stop it with `Ctrl+C` (or `docker compose down`).

For development instead (reloads on save): `docker compose -f compose.dev.yaml up --build`.

**Option B: Without Docker.** Needs Node.js 22.22 or later (developed on v26.3.0) and npm.

```bash
npm install    # once: installs both apps
npm run dev    # starts the frontend, the API and the database tunnel
```

### 3. Open the app

| What     | Address               |
|----------|-----------------------|
| The app  | http://localhost:3000 |
| The API  | http://localhost:3001 |

Ports 3000 and 3001 must be free. With Docker you can use others:
`WEB_PORT=3010 API_HOST_PORT=3011 docker compose up --build`, then open http://localhost:3010.

### 4. Log in

Click **Log in** and use a demo account. There's one per role below Root, all
ready to use (no forced password change). The passwords are in `umpisa-test-be/.env`.

| Username     | Role      | Password (in `umpisa-test-be/.env`) |
|--------------|-----------|-------------------------------------|
| `demo_user`  | User      | `DB_DEMO_USER_PASSWORD`             |
| `demo_mod`   | Moderator | `DB_DEMO_MOD_PASSWORD`              |
| `demo_admin` | Admin     | `DB_DEMO_ADMIN_PASSWORD`            |

They already exist in the database. `npm run db:demo` (in `umpisa-test-be`,
with the tunnel open) creates them, or resets their passwords, roles and status
to the values in `.env`. The Root account is created with `npm run db:root`.

Other commands from the repo root: `npm run build`, `npm run lint`, `npm test`.

---

## Features

### Login

- Log in at `/login`. A new account starts with a temporary password: after logging in it lands on Settings → Password, and a banner asks for the change. Until then it can only browse. Changing it ends all sessions, and the user logs in again.
- Logged-out visitors can browse public profiles and posts. Private ones need a login.

### Workflow 1: Write and discuss a post

1. Feed → click "Write a post…", fill in Title and Body, then **Post**. The new post's page opens.
2. On the post, people react (hover the emoji button and pick one) and comment.
3. **Share** copies a link with a share token. Opening it counts as a share and raises the post in Trending.

### Workflow 2: Moderate and manage

1. As `demo_mod`, delete an unwanted comment or post (it asks first). This works on Users' and Moderators' content, but not Admins' or Root's.
2. As `demo_admin`, go to Settings → Dashboard → Users, search for someone, pick a lower role and **Save**.
3. Settings → Dashboard → Audit logs shows who changed what, with before/after values, filterable by action or actor.

### Screens

- **Feed** (`/`): Trending (default) and Fresh tabs, an expanding "Write a post…" field, infinite scroll.
- **Post** (`/posts/:id`): the post, reactions, Share, comments; `/posts/:id/edit` edits your own post.
- **Profile** (`/profile/:username`): a banner that collapses as you scroll, and Posts / Comments / Reactions tabs.
- **Settings** (`/settings/...`): Profile, Privacy, Password, and a Dashboard (Users, Audit logs) for higher roles.
- **Login** (`/login`).

### Extras

- [x] Dockerized (production and dev setups)

---

## Tech stack

| Layer    | Choice |
|----------|--------|
| Frontend | React 19, TypeScript, Vite 8 (React Compiler), React Router 8 (declarative), `@rnine/ninesync` (my own UI library), axios, `@tanstack/react-virtual`, lucide-react |
| Backend  | NestJS 12, TypeScript (ESM), `@nestjs/authentication` (sessions in MySQL, scrypt passwords), `@nestjs/config`, `class-validator`, `@nestjs/throttler`, multer (image uploads) |
| Database | MySQL 8.4 on my server, `mysql2`, reached through a Cloudflare tunnel (`cloudflared`) |
| Testing  | Vitest in both apps; Testing Library + jsdom for the frontend's components |
| Tooling  | npm workspaces + Turborepo, ESLint (FE), oxlint + Prettier (BE), Docker Compose |

**Why these choices**

- ninesync is my own UI library, so the look stays consistent, and I added what was missing (Banner, Divider, Modal) myself.
- NestJS's first-party packages (authentication, config, throttler) instead of hand-written auth. Sessions are stored in MySQL, so logging out and ending every session actually take effect.
- MySQL on my server through a Cloudflare tunnel, so graders use the same data without running a database.
- Turborepo with npm workspaces: one install, one command.

---

## Project structure

```
umpisa-test/
├── umpisa-test-fe/              # React + Vite frontend
│   └── src/
│       ├── components/          # shared components (AppNav, InfiniteList, ReactionPicker, ...)
│       ├── context/             # the logged-in user (AuthProvider, useAuth)
│       ├── modules/             # API calls and helpers per area (auth, posts, users, audit, common)
│       ├── pages/               # Feed, Post, Profile, Settings, Login
│       └── test/                # test setup and helpers
├── umpisa-test-be/              # NestJS API
│   ├── db/schema.sql            # the tables, run by hand
│   ├── scripts/                 # db-tunnel, db-root, db-demo
│   ├── test/                    # unit-test helpers (mocks, fixtures)
│   └── src/modules/
│       ├── auth/                # login, logout, /me, sessions, users repository
│       ├── account/             # your own profile, privacy, images, password
│       ├── users/               # profiles, the Users dashboard, role changes
│       ├── posts/               # feed, posts, comments, reactions, shares
│       ├── audit/               # audit log entries and the Audit logs list
│       ├── roles/               # role levels
│       └── database/            # the mysql2 pool and transactions
├── Dockerfile, compose.yaml, compose.dev.yaml, docker/nginx.conf
├── PLANNING.md                  # the plan and every decision
└── AI_DISCLOSURE.md             # where and how AI was used
```

---

## API

Every route is under `/api`. Logged-in requests use the session cookie set by login.

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/auth/login` | No | Log in (10 a minute per IP) |
| POST | `/auth/logout` | Yes | Log out |
| GET | `/auth/me` | Yes | The logged-in user |
| PATCH | `/account/profile` | Yes | Names, name format, bio, privacy |
| PUT / DELETE | `/account/avatar`, `/account/cover` | Yes | Upload (multipart `file`, PNG/JPEG/WebP/GIF, 10 MB) or remove an image |
| PATCH | `/account/password` | Yes | Change password (ends all sessions) |
| GET | `/users/:username` | No* | A profile (*private profiles need a login) |
| GET | `/users/:username/avatar`, `/cover` | No* | A profile's images |
| GET | `/users/:username/posts`, `/comments`, `/reactions` | No* | A profile's tabs |
| GET | `/users` | Admin, Root | The Users list (search, pages) |
| PATCH | `/users/:id/role` | Admin, Root | Change a role (only roles below yours) |
| GET | `/audit-logs` | Moderator and up | Audit entries for your role and below |
| GET | `/posts` | No | The feed (`sort=trending` or `newest`, 20 per page) |
| GET / POST | `/posts`, `/posts/:id` | Read: No* / Write: Yes | Read, create, edit (`PATCH`), delete (`DELETE`) posts |
| GET / POST | `/posts/:id/comments` | Read: No* / Write: Yes | List or add comments |
| PATCH / DELETE | `/comments/:id` | Yes | Edit or delete a comment |
| PUT / DELETE | `/posts/:id/reaction`, `/comments/:id/reaction` | Yes | Set, change or remove your reaction |
| GET / DELETE | `/posts/:id/reactions[/:userId]`, `/comments/:id/reactions[/:userId]` | No* / Moderator and up | Who reacted; delete someone's reaction |
| POST | `/posts/:id/shares` | No | Get a share link token (20 a minute per IP) |
| POST | `/shares/:token/visits` | No | Count a visit of a shared link (30 a minute per IP) |

Full request and response details are in [PLANNING.md](PLANNING.md) (API section).

---

## Testing

```bash
npm test                         # from the root: both apps' unit tests (through Turborepo)
```

| App | Tests | What they cover |
|-----|-------|-----------------|
| API (`umpisa-test-be`) | `*.spec.ts` beside the code | Controllers and services with mocked repositories: login and its audit, profile/privacy/image/password rules, role changes, audit-log visibility, post/comment/reaction/share rules, the feed's options; plus pure logic (display names, image types, permissions, transactions) |
| Frontend (`umpisa-test-fe`) | `*.test.ts(x)` beside the code | Components and pages with Testing Library: the reaction picker, dates, the infinite list, Settings tabs and access, the route guard, the composer and password forms, the confirm dialog; plus the API helpers |

In either app folder: `npm test` once, or `npm run test:watch` to re-run on save. The API also has `npm run test:cov`.

**End-to-end tests (Playwright, real browser)** run against the running app, from the repo root:

```bash
npx playwright install chromium   # once
npm run test:e2e                  # with the app running (Quick start)
```

They log in as the demo accounts (passwords from `umpisa-test-be/.env`, including `DB_DEMO_TEMP_PASSWORD` for the TEMP account `demo_temp`) and, for the Root tests, `ROOT_PASSWORD` in `umpisa-test-fe/.env`. They write to the shared database as those accounts and clean up after themselves. `e2e/limits.spec.ts` checks the share rate limit; run it alone and last (`npx playwright test e2e/limits.spec.ts`), since sharing stays blocked for a minute afterwards. Other addresses: `E2E_BASE_URL`, `E2E_API_URL`.

---

## Environment variables

API (`umpisa-test-be/.env`):

| Variable | Default | Description |
|----------|---------|-------------|
| `DB_HOST`, `DB_PORT` | `127.0.0.1`, `3307` | Where the tunnel listens (Docker sets `DB_HOST=db-tunnel`) |
| `DB_USER`, `DB_PASSWORD`, `DB_NAME` | –, –, `umpisa` | The MySQL account and database |
| `DB_TUNNEL_CLIENT_ID`, `DB_TUNNEL_CLIENT_SECRET` | – | The Cloudflare tunnel's service token |
| `DB_ROOT_TEMP_PASSWORD` | – | Root's temporary password (`npm run db:root`) |
| `DB_DEMO_USER_PASSWORD`, `DB_DEMO_MOD_PASSWORD`, `DB_DEMO_ADMIN_PASSWORD`, `DB_DEMO_TEMP_PASSWORD` | – | The demo accounts' passwords (`npm run db:demo`; `demo_temp` is a TEMP account) |
| `API_PORT` | `3001` | Port the API listens on |
| `API_FE_ORIGIN` | `http://localhost:3000` | The frontend's origin (CORS, CSRF, sessions) |
| `API_TREND_W_LIKES`, `API_TREND_W_COMMENTS`, `API_TREND_W_SHARES`, `API_TREND_GRAVITY` | `1`, `2`, `3`, `1.8` | The trending formula: `(reactions·W_LIKES + comments·W_COMMENTS + shares·W_SHARES) / (age_hours + 2)^GRAVITY` |

Frontend (`umpisa-test-fe/.env`):

| Variable | Default | Description |
|----------|---------|-------------|
| `VITE_API_URL` | `http://localhost:3001` | The API's address, as the browser reaches it |

---

## Design decisions & trade-offs

- Roles rank by their level in the `roles` table. The API checks permissions on every request; the UI only hides what you can't do.
- Every change is saved in the same transaction as its audit entry.
- Posts and comments are soft-deleted. Users are never deleted, only set to DELETED.
- Trending is computed in SQL when the feed loads, with stable paging. That's fine at this size; at scale, scores would need to be stored ahead of time.
- Images are stored in MySQL, with their type read from the file's bytes. It's simple, but can't be served from a CDN.
- With more time: frontend tests and API end-to-end tests, plus the plan's nice-to-haves (the mobile bottom menu, a WYSIWYG editor, threaded comments, sign-up with Admin approval).

---

## License

[MIT](LICENSE), for the whole monorepo (both apps). Copyright (c) 2026 Arnin Aaron Mendoza.

---

## AI usage disclosure

AI (Claude Code) was used during this exam. See [AI_DISCLOSURE.md](AI_DISCLOSURE.md)
for which parts it helped with.
