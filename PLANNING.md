# Planning

Decisions made so far for the exam app. Items marked **Deferred** are not decided yet.

**How the work is done (from 2026-12-16):** feature by feature, following this plan. The AI writes the code for each feature and asks me for every decision; it doesn't decide anything itself. I switched to this because there is little time compared with the size of the project.
- The AI asks only a few questions at a time, in an order where each leads on from the last.
- When a question has choices, the AI lists them.
- When a milestone is reached, the AI tells me, and I decide whether to commit or skip.
- Order of the next screens (decided 2026-12-17): Profile, then Settings, then the Feed last (I expect it to be the most complicated).

---

## The app

- A blog for developers, with posts, comments and reactions.
- Creating posts, comments and reactions requires being logged in.

## Tech

| Part | Decision |
|------|----------|
| Frontend | React + Vite + TypeScript (`umpisa-test-fe`) |
| UI components | `@rnine/ninesync` (my own library), minimal extra styling. Shared components not in it go in `src/components` |
| Routing | React Router, declarative mode |
| Backend | NestJS + TypeScript (`umpisa-test-be`) |
| Database | MySQL 8.4, hosted on my server (see Database) |
| Tests | Vitest in both apps (frontend: Testing Library + jsdom) |
| Containers | Frontend and backend only. The database is not run in Docker. Built 2026-12-17: one root `Dockerfile` (stages `deps`, `db-tunnel`, `dev`, `api`, `web`), `compose.yaml` for production (`docker compose up --build`: compiled API, frontend served by nginx) and `compose.dev.yaml` for dev (`docker compose -f compose.dev.yaml up --build`: Vite and `nest start --watch` with the source mounted, polling for changes). The tunnel runs in its own `db-tunnel` container; the API reaches it at `db-tunnel:3307`. Host ports 3000/3001 by default, `WEB_PORT` / `API_HOST_PORT` to change them. |
| Monorepo | npm workspaces + Turborepo (`turbo` 2.11.16), set up by the AI with full control while I was away (2026-12-17). Root `npm install` installs both apps; root `npm run dev` runs both (`turbo run dev`). One `package-lock.json` at the root. |

- **MySQL client library:** `mysql2`.

## API

- Separate endpoints for account actions (changed from a single `/api/account` endpoint, which would get hard to manage).

| Method | Path | Who can call it | Sends | Returns |
|---|---|---|---|---|
| `POST` | `/api/auth/login` | Anyone (`@Public()`) | `{ username, password }` | `200` + session cookie, `{ id, username, role, user_status }`; `401` on a wrong username or password, and the same `401` for a `DELETED` user |
| `POST` | `/api/auth/logout` | Logged in | nothing | `204`; ends this browser's session (`signInService.signOut()`) |
| `GET` | `/api/auth/me` | Logged in, including `TEMP` users | nothing | `{ id, username, role, user_status, f_name, m_name, l_name, bio, is_private }`; `401` if not logged in |
| `PATCH` | `/api/account/password` | Logged in, including `TEMP` users | `{ currentPassword, newPassword }` | `204`; hashes and saves the new password, sets `user_status` to `NORMAL`, ends all of the user's sessions (`signInService.signOutEverywhere(userId)`) |
| `PATCH` | `/api/account/profile` | Logged in, not `TEMP` | `{ fName?, mName?, lName?, bio?, nameFormat?, isPrivate? }` (at least one) | `204`; saves the fields sent; `403` `The root account is always private` when the root account sends `isPrivate: false`; `400` `Nothing to update` for an empty body |
| `PUT` | `/api/account/avatar`, `/api/account/cover` | Logged in, not `TEMP` | `multipart/form-data`, field `file` | `204`; the type is read from the file's bytes (PNG, JPEG, WebP, GIF), not the browser's; `400` for another type or no file; over 10 MB is refused by multer |
| `DELETE` | `/api/account/avatar`, `/api/account/cover` | Logged in, not `TEMP` | nothing | `204`; removes the image (nothing logged when there was none) |
| `GET` | `/api/users` | Admin and Root, not `TEMP` | query `search?`, `page?`, `pageSize?` (10, 20 or 50; default 20) | `{ items: [{ id, username, displayName, role, userStatus }], total }`; everyone, `DELETED` included, by username; `search` matches part of the username or any name |
| `PATCH` | `/api/users/:id/role` | Admin and Root, not `TEMP` | `{ role }` (`USER`, `MODERATOR` or `ADMIN`; never `ROOT`) | `204`; `403` for your own role, Root's role, a user not below you, or a role not below yours; `400` for the role they already have |
| `GET` | `/api/posts` | Anyone; private authors' posts only for logged-in users | query `sort?` (`trending`, the default, or `newest`), `offset?`, `asOf?` (the first page's time) | `{ asOf, items }`, 20 public posts per page: `{ id, title, excerpt (first 500 characters), createdAt, updatedAt, author, counts { reactions, comments, shares }, canEdit, canDelete }` |
| `GET` | `/api/users/:username/posts`, `/comments`, `/reactions` | Same as the profile (`401` private when logged out, `404` unknown or `DELETED`) | query `offset?` (and `asOf?` for posts) | 20 per page, newest first: posts as feed items; comments `{ id, body, createdAt, updatedAt, post { id, title } }`; reactions `{ kind, reaction, createdAt, post { id, title }, commentId }` |
| `GET` | `/api/posts/:id` | Anyone; a private author's post needs a login | nothing | `{ id, title, body, createdAt, updatedAt, author, reactions (count per kind), myReaction, counts { comments, shares }, canEdit, canDelete }`; `401` private, `404` missing or deleted |
| `POST` / `PATCH` / `DELETE` | `/api/posts`, `/api/posts/:id` | Logged in, not `TEMP`; edit: own only; delete: own, or by role | `{ title, body }` | create returns `{ id }`; delete is a soft delete |
| `GET` / `POST` | `/api/posts/:id/comments` | Read: anyone who can see the post; write: logged in, not `TEMP` | query `offset?` / `{ body }` | `{ total, items }` 20 per page, oldest first / `{ id }` |
| `PATCH` / `DELETE` | `/api/comments/:id` | Own only / own, or by role | `{ body }` | `204`; soft delete |
| `PUT` / `DELETE` | `/api/posts/:id/reaction`, `/api/comments/:id/reaction` | Logged in, not `TEMP` | `{ reaction }` | `204`; sets, changes or removes your reaction |
| `GET` | `/api/posts/:id/reactions`, `/api/comments/:id/reactions` | Anyone who can see it | nothing | `[{ userId, username, displayName, reaction, canDelete }]` |
| `DELETE` | `/api/posts/:id/reactions/:userId`, `/api/comments/:id/reactions/:userId` | Yours, or Moderator and up by role | nothing | `204` |
| `POST` | `/api/posts/:id/shares` | Anyone (logged out too) | nothing | `{ token }` for the copied link's `?share=`; counts a copy |
| `POST` | `/api/shares/:token/visits` | Anyone | nothing | `204`; counts a visit (the frontend sends it once per browser) |
| `GET` | `/api/audit-logs` | Moderator and up, not `TEMP` | query `action?`, `actor?` (part of the username), `page?`, `pageSize?` | `{ items: [{ id, createdAt, actor, actorRole, action, target, details }], total }`, newest first, only the entries the viewer may see |
| `GET` | `/api/users/:username` | Anyone (`@Authenticate({ optional: true })`); a private profile needs a logged-in user | nothing | `{ id, username, displayName, role, bio, isPrivate, hasAvatar, hasCover }`; `401` `This profile is private` for a private profile when not logged in; `404` `Profile not found` for an unknown or `DELETED` user |
| `GET` | `/api/users/:username/avatar` | Same as the profile | nothing | The image bytes with the stored MIME type as `Content-Type`; same `401`/`404` as the profile; `404` `No image` when not set |
| `GET` | `/api/users/:username/cover` | Same as the profile | nothing | As `/avatar`, for the cover image |

- Order of work: the HTTP requests first, then models if needed.
- First step (login): `POST /api/auth/login`, `GET /api/auth/me` and `PATCH /api/account/password`. `POST /api/auth/logout` was added with the navigation.
- Ports: frontend `3000`, backend `3001` (`API_PORT` in `umpisa-test-be/.env`).
- Env variable names are grouped by prefix: `DB_` for the database (including the tunnel and the Root script), `API_` for the backend server, and `VITE_` (required by Vite) for the frontend.
  - Backend: `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_TUNNEL_CLIENT_ID`, `DB_TUNNEL_CLIENT_SECRET`, `DB_ROOT_TEMP_PASSWORD`, `API_PORT`, `API_FE_ORIGIN`, `API_TREND_W_LIKES`, `API_TREND_W_COMMENTS`, `API_TREND_W_SHARES`, `API_TREND_GRAVITY`.
  - Frontend: `VITE_API_URL`.
- NestJS modules: `DatabaseModule` (mysql2 connection pool), `AuthModule` (session store, cookie provider, `/api/auth`), `AccountModule` (`/api/account`), `UsersModule` (`/api/users`, profiles and the Users dashboard), `AuditModule` (`/api/audit-logs`, and writing entries), `RolesModule` (role levels from the `roles` table).
- The API loads `.env` with `@nestjs/config`.
- Session lifetimes: the `@nestjs/authentication` defaults (7 days absolute, 1 day idle).
- The frontend reaches the API through CORS:
  - The frontend gets the API's URL from `VITE_API_URL` in `umpisa-test-fe/.env` (with an `umpisa-test-fe/.env.sample` in the repo).
  - The API gets the frontend's origin from `API_FE_ORIGIN` in `umpisa-test-be/.env` (also in `.env.sample`). It's used for CORS, `session.trustedOrigins` and CSRF protection.
- CSRF protection is on: `app.enableCsrfProtection()` with the frontend's origin as a trusted origin.
- All `DATETIME` columns hold UTC: the API's pool uses `mysql2`'s `timezone: 'Z'` (2026-12-17). Before that, `mysql2` wrote the process's local time, so rows written on my machine (UTC+8) and in Docker (UTC) disagreed, and the Docker API hid my posts as "in the future". At my request the AI shifted the 57 rows written in UTC+8 back 8 hours in one transaction (sessions 2, audit_logs 44, posts 5, comments 1, post_reactions 1, comment_reactions 1, shares 1, share_visits 1), judging each row by its creation time.
- Every response sends `X-Content-Type-Options: nosniff` (images are served with their stored MIME type).
- Rate limits (`@nestjs/throttler`, per client IP, only on these routes; `429` past the limit): login 10 a minute, creating a share 20 a minute, recording a share visit 30 a minute.
- Every audited change runs in one database transaction with its audit entry (`DbPool.transaction()` in the database module; repositories, the session store included, use the transaction's connection through AsyncLocalStorage), so neither is saved without the other. Failed logins are a single audit insert.
- Request bodies are validated with Nest's `ValidationPipe` and DTO classes (`class-validator`, `class-transformer`), with `whitelist` and `forbidNonWhitelisted` on and `transform` off.
- Routes get `/api` from `app.setGlobalPrefix('api')`; controllers use `@Controller('auth')` and `@Controller('account')`.
- Module folders: `src/modules/<module>` (`database`, `auth`, `account`, `users`, `audit`, `roles`). The starter sample (`AppController`, `AppService`, their spec and the e2e test) is removed.
- Responses and errors:
  - `role` in responses is the role name only (`ROOT`, …). `is_private` is sent as `true`/`false`.
  - Login: `401` with `Invalid username or password` for a wrong username, a wrong password, or a `DELETED` user.
  - Password change: `403` with `Current password is incorrect` (checked first), then `400` with `New password must be different from the current password`.
  - A new password that is too long once normalised: `400` with `New password is too long`.
- A `DELETED` user's existing session ends on their next request.
- Expired sessions are deleted each time a new session is created (in the MySQL session store's `createSession`).
- ~~`npm test` and `npm run test:e2e` fail with "No test files found" until tests are written; left that way on purpose.~~ Since 2026-12-17 (fast-mode clean-up), `npm test` runs focused unit tests beside the code (`*.spec.ts`): display names, image type detection, the delete/edit rules, and the transaction wrapper. Completed later on 2026-12-17 (AI-generated at my request, made to test real behaviour): API controllers and services with mocked repositories (67 tests), and frontend components and pages with Vitest + Testing Library + jsdom (47 tests, `*.test.ts(x)`). `npm run test:e2e` still has no tests. The logged-in flows were checked once against the running API with a throwaway account (`ai_test`, set to DELETED afterwards).
- Field rules:
  - Login: `username` a non-empty string, at most 50 characters; `password` a non-empty string, at most 4096 UTF-8 bytes (`PasswordHasher`'s limit).
  - Profile settings: every field optional, at least one. `fName` and `lName` trimmed, 1–100 characters; `mName` up to 100 (empty saves as NULL); `bio` up to 160 characters (empty saves as NULL); `nameFormat` `FULL`, `DEFAULT` or `COMPACT`; `isPrivate` a boolean.
  - Password change: `currentPassword` as login's `password`; `newPassword` at least 8 characters and at most 4096 UTF-8 bytes, and different from `currentPassword`.
- Until 2026-12-16 I wrote the code with the AI guiding. From then on, see "How the work is done" at the top.

## Frontend (login step)

- HTTP: `axios`. The shared instance is in `src/modules/common/helpers.ts` (base URL from `VITE_API_URL`, sends cookies); the API calls are in `src/modules/auth/api.ts`.
- The logged-in user is shared app-wide: `AuthProvider` in `src/context/auth/AuthContext.tsx` (the context object itself is in `src/modules/auth/helpers.ts`), read with `useAuth()`. It is filled from `GET /api/auth/me` when the app loads, and again right after a login.
- Login (`/login`): on success, `TEMP` users go to `/settings/password`, everyone else to `/`. Errors show in the form's error alert. While sending, the form is busy (`FormSubmit`).
- Change password (moved on 2026-12-17 from its own `/change-password` page into Settings, `/settings/password`): Old, New and Repeat password are always shown. New and Repeat must match (`Passwords do not match`, checked in the browser). Errors show in the form's error alert. On success the user is sent to `/login`, which shows `Password changed. Log in with your new password.`
- ~~Feed (`/`): one line from `const [isLoggedIn, setIsLoggedIn] = useState(false)`, updated during render from the shared user: `Logged in as <username>` or `Not logged in`.~~ Removed 2026-12-17 (the feed is built).
- `TEMP` banner: `src/components/TempBanner/TempBanner.tsx`, ninesync `Banner` (tone warning, title `You are using a temporary password`, action `Change password` to `/settings/password`; hidden there).
- Navigation: `src/components/AppNav/AppNav.tsx`, a layout route around `/`, `/profile/:username` and `/settings/*` (not `/login`).
  - Laid out after rnine.dev, not with `AppShell` (I don't want a collapsing menu): the `Wordmark` "GeneSees" (a word play on Genesis and Sees; written "Genesees" until 2026-12-17) fixed in the top-left corner; the menu fixed in place, in a centred group with the page to its right. Below 900px (ninesync's md breakpoint) the menu sits above the page.
  - ninesync `MenuRail` + `Divider` + a second `MenuRail`. Logged in: Feed, Profile, Settings | Log out. Logged out: Feed | Log in.
  - A `Divider` between Feed and Profile/Settings. Profile, Settings and that divider slide up under Feed on log out and back down on log in (custom CSS in `AppNav.scss`; ninesync has no animation for this). They are a separate `MenuRail`, so they're numbered 01, 02.
- Login button while sending: `Logging in...`.
  - Log out first asks in a ninesync `Modal` (added in ninesync 0.10.0): title "Log out?", body "Are you sure you want to log out?", buttons Cancel (ghost) and Log out (primary); the backdrop, Escape and the × button also cancel. On Log out the dialog closes at once and the menu's `Progress` shows.
  - Log out calls `POST /api/auth/logout`, clears the shared user and goes to `/`. If it fails, a danger `Alert` with the error shows above the page.
- `/settings`: see Screens, 4. Settings.
- ninesync's mood boot script is put first in `index.html`'s `<head>` by a small Vite plugin (`vite.config.ts`, from `@rnine/ninesync/pages`), so the first paint has the saved theme.
- The theme toggle sits above sticky bars (the profile banner no longer covers it).
- Counts read "1 comment" / "2 comments" (and shares).
- Form validation (2026-12-17, after the e2e run): Login, Change password, Profile settings, the composer, Edit post and comments. While a form is invalid its submit button is disabled; a field shows its error after it's been left, then follows the typing. Names and usernames: length checks only. Login only checks the fields aren't empty. New passwords need at least 8 characters, a lowercase and an uppercase letter, a number and a special character (anything that isn't a letter or a number), checked in the form and enforced by the API.
- Unknown addresses show a "Page not found" page (inside the main layout, with a button back to the feed); unknown Settings and Dashboard addresses go to the first tab/item the user can open. The login card has a "Back to the feed" link.
- A TEMP login goes to `/settings/password` (the login page has one redirect that depends on the status). Paging in Users and Audit logs no longer jumps back to page 1 when used right after opening (the page resets only when the applied search text changes).
- End-to-end tests (Playwright, `npm run test:e2e`, in `e2e/`) cover every area as each demo account, `demo_temp` and Root, written and run by AI subagents in parallel against the Docker app.
- The page always keeps room for its scrollbar (`scrollbar-gutter: stable` on `html`, in `main.scss`), so the layout doesn't shift when the scrollbar appears.
- Theme toggle: ninesync's `MoodToggle` as it is (Auto, which follows the system, Light, Dark), fixed in the top-right corner on every page. It remembers the choice in the browser (localStorage and a cookie), not in the user's account.
- A logged-in user who opens `/login` is redirected to `/`. `/login` waits for the first `GET /api/auth/me` (a ninesync `Skeleton` meanwhile), so the form doesn't flash before the redirect.
- `/settings` is guarded by `src/components/RequireAuth/RequireAuth.tsx` (a layout route inside `AppNav`): logged-out users are redirected to `/`. It also waits for the first `/me`, with a `Skeleton`.
- Loading indicators:
  - First page load: a thin animated bar across the top of the window, in plain CSS in `index.html`, until React replaces it.
  - First `GET /api/auth/me`: the menu column and the page area show a ninesync `Skeleton` until it answers (no logged-out menu shown first).
  - Log out: an indeterminate ninesync `Progress` labelled `Logging out`, under the menu, while the request runs.
- The `TEMP` banner sits at the top of the page area, to the right of the menu (inside `AppNav`), not above the whole app.
- `dompurify`: `@rnine/core` 0.9.0 pins 3.2.6, which has advisories. Fixed both ways: an npm `overrides` entry (moved to the root `package.json` with the monorepo) forced 3.5.1; `@rnine/core` 0.10.0 depends on `^3.5.1`, so the override was dropped on 2026-12-17.
- The login card has a `Divider` after its title.
- `@rnine/ninesync` 0.9.0 (adds `Banner` and `Divider`); upgraded to 0.10.0, pinned (adds its own `Modal`), on 2026-12-17.
- Frontend dev server port: `3000` (`vite.config.ts`).

## Auth

- `@nestjs/authentication`, NestJS's own package.
- Passwords are hashed with its `PasswordHasher` (scrypt).
- Logged-in users are tracked with sessions (a session cookie). Sessions are stored in MySQL.
- A user who still has to change their password has `user_status` = `TEMP` (see Roles) and is shown a banner asking them to change it.
- Users table columns: `id`, `username`, `password` (a one-way hash, not encryption), `role`, `user_status`, `l_name`, `f_name`, `m_name`, `bio`, `profile_media`, `is_private`.

## Database

- Hosted on my server. The app connects to it there throughout development and for grading; there's no Docker database.
- Name: `umpisa`. The app connects as the MySQL account `umpisa`, which has all privileges on the `umpisa` database only.
- Reached through a Cloudflare tunnel: `npm run db:tunnel` in `umpisa-test-be` (`scripts/db-tunnel.ts`) opens `127.0.0.1:3307` → `db.rnine.dev`. It uses the `cloudflared` npm package, which downloads the `cloudflared` program on first run. It needs `DB_TUNNEL_CLIENT_ID` and `DB_TUNNEL_CLIENT_SECRET` in `.env`.
- `npm run dev` runs the tunnel and the API together.
- The real `.env` (credentials) is not in the repo. It is sent to graders over a secure, private channel. A sample env file with the variable names is in the repo.
- Roles:
  - `users.role` is an ENUM: `USER`, `MODERATOR`, `ADMIN`, `ROOT` (default `USER`). It is a foreign key to the `roles` table (`ON DELETE RESTRICT`).
  - The `roles` table holds each role's `level`, which decides who outranks whom. Levels can be changed; two roles can't share a level (`UNIQUE`).
  - Starting levels, inserted by `schema.sql` (existing rows are skipped, so changed levels are kept): `USER` 0, `MODERATOR` 5, `ADMIN` 10, `ROOT` 15.
  - Later, not in the login step: a role-permissions table (what each role can do), and per-user permissions that don't change the user's role.
- `user_status` values: `TEMP` (temporary password not changed yet, the default), `NORMAL`, `DELETED`.
- Users are never deleted from the table. A deleted account has `user_status` = `DELETED` and can't log in.
- The tables are created by `umpisa-test-be/db/schema.sql`, run by hand. It uses `CREATE TABLE IF NOT EXISTS`, so running it again keeps existing tables and data.
  - First run (2026-12-16): done by the AI at my request. Root was created then with `npm run db:root`, using a random temporary password the AI generated into `.env`.

Schema (types drafted by the AI, approved by me):

```sql
roles
  role          ENUM('USER','MODERATOR','ADMIN','ROOT') PRIMARY KEY
  level         TINYINT UNSIGNED NOT NULL UNIQUE

users
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY
  username      VARCHAR(50)  NOT NULL UNIQUE
  password      VARCHAR(255) NOT NULL        -- scrypt hash string
  role          ENUM('USER','MODERATOR','ADMIN','ROOT') NOT NULL DEFAULT 'USER'  → roles.role, ON DELETE RESTRICT
  user_status   ENUM('TEMP','NORMAL','DELETED') NOT NULL DEFAULT 'TEMP'
  f_name        VARCHAR(100) NOT NULL
  m_name        VARCHAR(100) NULL
  l_name        VARCHAR(100) NOT NULL
  name_format   ENUM('FULL','DEFAULT','COMPACT') NOT NULL DEFAULT 'DEFAULT'   -- added 2026-12-17
  bio           TEXT NULL
  profile_media MEDIUMBLOB NULL
  profile_media_type VARCHAR(100) NULL       -- added 2026-12-17: MIME type of profile_media
  cover_media   MEDIUMBLOB NULL              -- added 2026-12-17: profile banner image
  cover_media_type VARCHAR(100) NULL         -- added 2026-12-17: MIME type of cover_media
  is_private    BOOLEAN NOT NULL DEFAULT FALSE

sessions                                     -- shape from @nestjs/authentication's SessionRecord
  id             VARCHAR(43) PRIMARY KEY     -- base64url SHA-256 of the cookie token
  user_id        INT UNSIGNED NOT NULL  → users.id
  created_at     DATETIME(3) NOT NULL
  expires_at     DATETIME(3) NOT NULL
  last_active_at DATETIME(3) NOT NULL
  mfa            ENUM('pending','verified') NULL
  metadata       JSON NULL
                                             -- user_id: ON DELETE RESTRICT
```

The package types user IDs as strings (`userId: string`), so the backend converts to and from the numeric `users.id`.

## Testing

- Vitest in both apps.
- At least one page gets tests I write by hand. The AI generates the rest.
- **Deferred:** when and how the tests get written.

---

## Accounts

- People log in with a **username**.
- A backend script creates the root admin account. Root's username and names are written in the script; its temporary password comes from `.env`.
  - Run with `npm run db:root` (`umpisa-test-be/scripts/db-root.ts`).
  - Root: username `root`, `f_name` Admin, `l_name` Root, `role` `ROOT`, `user_status` `TEMP`.
  - Password from `DB_ROOT_TEMP_PASSWORD` in `.env`.
  - If `root` already exists, the script asks for confirmation: yes resets the password from `.env`, sets `user_status` back to `TEMP` and ends all of root's sessions; anything else stops with nothing changed.
- Other accounts are created by hand with MySQL queries.
- Demo accounts for graders (2026-12-17): `demo_user` (USER), `demo_mod` (MODERATOR), `demo_admin` (ADMIN), all `NORMAL`, and (added later for the e2e tests) `demo_temp` (USER, `TEMP`, `DB_DEMO_TEMP_PASSWORD`), created or reset by `npm run db:demo` with one password each from `.env` (`DB_DEMO_USER_PASSWORD`, `DB_DEMO_MOD_PASSWORD`, `DB_DEMO_ADMIN_PASSWORD`; the AI generated the values into my `.env`). Already created on the database.
- On first login, the user must change their password. This includes Root.
  - Until it's changed, the account's `user_status` is `TEMP`, and a banner asks the user to change their temporary password.
  - The change happens at `/settings/password` (the only Settings tab a `TEMP` user can open).
  - Once the password is changed, `user_status` becomes `NORMAL`. The account's role stays as it was.
  - After changing it, the user goes back to `/login` to log in.
- Sign-up is not part of the base app (see Nice-to-haves).

## Roles

Order, highest first: **Root → Admin → Moderator → User**. Each role has every permission of the roles below it.

**`TEMP` accounts** (`user_status` = `TEMP`: a temporary password not yet changed), whatever their role, have only the permissions in the `TEMP` column below. That's like a public (logged-out) user, but with an account: they can browse, but can't create posts, comments or reactions. `user_status` is not a role.

| Permission | `TEMP` | User | Moderator | Admin | Root |
|---|:-:|:-:|:-:|:-:|:-:|
| Create, read, edit, delete **own** posts, comments, reactions | | ✓ | ✓ | ✓ | ✓ |
| Read others' posts, comments, reactions | ✓ | ✓ | ✓ | ✓ | ✓ |
| Delete others' posts, comments, reactions (not Admin's or Root's) | | | ✓ | ✓ | ✓ |
| Delete Admins' posts, comments, reactions | | | | ✓ | ✓ |
| Delete Root's posts, comments, reactions | | | | | ✓ (own only) |
| Change roles below Admin | | | | ✓ | ✓ |
| Change an Admin's role | | | | | ✓ |
| Promote someone to Admin | | | | | ✓ |

Rules:
- Nobody can edit someone else's post, comment or reaction. Users edit their own only.
- Only Root can delete Root's posts, comments and reactions.
- Root's role can't be changed.
- Only Root can promote someone to Admin.
- Nobody can change their own role, including from the settings page.
- A role can change only roles below it. Moderators have only User below them, so in practice they can't change roles.

## Posts, comments, reactions

- **Comments:** a flat list.
- **Reactions:** 😂 👍 ❤️ 😢 😮 👏
  - One reaction per user per post.
  - One reaction per user per comment.
- **Shares** (added 2026-12-17): Share copies the post's address with `?share=<token>` to the clipboard. Each click creates a token (a "copy"); opening a link with a token counts a "visit", once per browser (remembered in localStorage). Logged-out visitors can share too.
- Deleting a post or comment is a soft delete (`deleted_at`); deleted ones are hidden everywhere. Posts and comments of `DELETED` users are hidden too.
- Who can delete: your own; from Moderator up, content whose author's role is at or below yours (by `roles.level`), so Moderators can't delete Admins' or Root's, and Admins can't delete Root's. The same for reactions.
- Tables (drafted by the AI, approved by me; created on the database by the AI on 2026-12-17, empty, and in `schema.sql`): `posts` (title up to 200, body up to 50,000 characters), `comments` (up to 2,000), `post_reactions`, `comment_reactions` (`LAUGH`, `LIKE`, `HEART`, `SAD`, `WOW`, `CLAP`), `shares` (token, post, sharer or NULL), `share_visits`.

## Visibility

- Each profile is **public** or **private**, set on the settings page.
- A post takes the visibility of its author's profile.
- Comments and reactions take the visibility of the post they're on.
- Public profiles and posts can be seen by anyone, logged in or not.
- Private profiles and posts:
  - can be seen only by logged-in users, including through a direct link
  - ~~never appear in the feed (newest or trending).~~ Changed 2026-12-17: never appear in the feed for logged-out visitors; logged-in users see them in the feed (this includes the root account's posts).

---

## Screens

Login comes in addition to these. It's a route at `/login` that users go to; logged-out users are not redirected to it.

### 1. Feed
- Sorted by **newest** or **trending**.
- ~~**Deferred:** the trending formula.~~ Decided 2026-12-17: `score = (likes * w_likes + comments * w_comments + shares * w_shares) / (age_hours + 2) ^ gravity`.
  - likes = all reactions on the post; shares = copies + visits.
  - Weights in the backend `.env`: `API_TREND_W_LIKES=1`, `API_TREND_W_COMMENTS=2`, `API_TREND_W_SHARES=3`, `API_TREND_GRAVITY=1.8` (values suggested by the AI at my request: gravity is the value commonly cited for Hacker News's formula, not checked against a source; the weights are the AI's own, by effort per action).
- Built 2026-12-17 at `/`: ninesync `Tabs` Trending (the default, `/`) then Fresh (renamed from Newest; the sort value stays `newest`, `?sort=newest`), with an expanding "Write a post…" field above the tabs (Title, Body, Post / Cancel) for logged-in, non-`TEMP` users.
- Infinite scroll with virtualization (`@tanstack/react-virtual`, window scrolling): 20 posts per request, 5 rows rendered beyond the visible ones, and the next page loads when 5 unseen rows are left. Every page uses the first page's time (`asOf`), so new posts don't shift the pages.
- Each card: author avatar and name (to their profile), date, title (to the post), a 3-line excerpt, reaction / comment / share counts, Share, and Edit / Delete when allowed (Delete asks first in a `Modal`).
  - Changed 2026-12-17: the reaction count is replaced by the same reaction picker as the post page, so posts can be reacted to from the feed and from a profile's Posts tab (clicking the counts shows who reacted). Feed items now also carry `reactions` (count per kind) and `myReaction`.
- Dates: relative under 12 hours ("3h ago"), then absolute; the full date in a tooltip.

### 2. Post page
- One blog post per page.
- Built 2026-12-17 at `/posts/:id`: the post, its reactions, Share, Edit / Delete when allowed, and the comments (a form to add one, the list oldest first, 20 at a time with Load more, inline editing, Delete asks first).
- Reactions (a custom component): each emoji that has reactions with its count (click to see who reacted; Moderators and up can delete reactions there, by role); a trigger showing your reaction, or a random emoji that cycles quickly through the emojis on hover; hovering, clicking or Enter opens the picker; picking reacts and closes it; picking your own again removes it.

### 3. Profile
- Any user can visit other users' profiles (subject to the visibility rules above).
- ~~**Left, 25% of width:** profile image (or a default image), name, bio, role.~~ ~~**Right, 75% of width:** tabs for the user's posts, comments and reactions.~~ Changed 2026-12-17 to the layout below.
- Address: `/profile/:username`. There is no `/profile` on its own; the menu's Profile item goes to the logged-in user's own address, and is shown as active on any profile.
- **The root account** (username `root`, the account `npm run db:root` creates; not every `ROOT`-role user) **is always private**: its `is_private` is set to true (done on the database 2026-12-17; `db:root` sets it when creating or resetting Root), and the API also treats it as private whatever the column says. Settings shows its switch on and disabled, and the API refuses to make it public (`403`).
- Open to logged-out visitors (no `RequireAuth`): the API answers `401` for a private profile when not logged in, and `404` for an unknown or `DELETED` user. The page shows a ninesync `EmptyState` for each: `This profile is private` / `Log in to see it` with a Log in button, and `Profile not found`.
- **Banner card** on top, with the tabs below it:
  - Cover image (`cover_media`, or the card's plain background when not set), avatar (`profile_media`, or ninesync `Avatar`'s initials when not set), name, `@username`, role badge, bio.
  - Collapses on scroll down to the avatar and name, following the scroll position (not one animation), and sticks to the top of the window. Built with a JS scroll listener (one update per animation frame) that sets a 0 to 1 progress variable for the styles (`useCollapseOnScroll.ts`). With reduced motion it still follows the scroll.
  - Role badge: an icon-only ninesync `Tag` with a lucide-react icon (Moderator: `Gavel`, Admin: `Shield`, Root: `Crown`), and the role's name in a `Tooltip` on hover. No badge for `USER`. Kept despite `Tooltip`'s docs (a focusable trigger; essential information not only in the tooltip): keyboard users don't get the tooltip.
  - `lucide-react` 1.61.0 (pinned, the version `@rnine/core` uses) added to the frontend.
  - Sizes (cover height, avatar sizes) are starting values, to be tuned after seeing it.
- **Name:** each user picks the format on the Settings page (`users.name_format`): `FULL` "First Middle Last", `DEFAULT` "First Last" (the default), `COMPACT` "First L.". The API builds the `displayName`.
- **Tabs:** Posts, Comments, Reactions. Each shows `Nope, nothing is here... yet.` while it has nothing.
  - Filled 2026-12-17, newest first, each a virtualized infinite list like the feed (20 at a time, 5-row buffer).
  - Posts: the same cards as the feed. Comments: the comment (3-line clamp), its date and "on <post title>" linking to the post. Reactions: the emoji, "Reacted to <post title>" or "Reacted to a comment on <post title>", and the date.
  - Comments and reactions on posts the viewer couldn't open (private authors, viewer logged out) are left out.
  - The tab bar sticks right under the banner while scrolling (at the banner's current height, as it collapses).

### 4. Settings
- Edit everything shown on the profile, except the role.
- Change password.
- Public / private profile toggle.
- **Dashboard tab** (higher roles only), with a nav bar on the left:
  - **Users:** for changing roles. Hidden from Moderators.
  - **Audit logs**
- Built 2026-12-17 as ninesync `Tabs`, each tab its own sub-path: **Profile** (`/settings/profile`), **Privacy** (`/settings/privacy`), **Password** (`/settings/password`), **Dashboard** (`/settings/dashboard`). `/settings` opens the first tab the user can use.
  - `TEMP` users: only Password; the other tabs are shown disabled.
  - Dashboard: hidden for `USER`; Moderators see only Audit logs.
- **Profile:** click the cover or the avatar to pick a new image (PNG, JPEG, WebP or GIF, up to 10 MB); it uploads right away. A Remove button for each set image. Then First name and Last name (required), Middle name, Name format (`SegmentedControl` Full / Default / Compact, with a "Shown as" preview), Bio (160 characters), saved with a Save button and a success `Alert` "Profile saved". The username isn't editable.
- **Privacy:** the "Private profile" `Switch` with a Save button and a success `Alert` "Settings saved". For the root account it's on and disabled, described "The root account is always private".
- **Password:** the old change-password form (Old, New, Repeat password). On success the user logs in again.
- **Dashboard** (`MenuRail` on the left, each item a sub-path):
  - **Users** (`/settings/dashboard/users`, Admin and Root): `Table` of every user (`DELETED` included) with a search (username and names), Status, and a role `Select` plus Save per row. Only rows and roles the rules allow are editable. `Pagination` with rows per page 10 / 20 / 50, starting at 20.
  - **Audit logs** (`/settings/dashboard/audit-logs`): `Table` (when, actor, actor's role then, action, target, details), filters for action and actor, the same `Pagination`.
- Role rules for the Users list: a role changes only roles below it, to a role below it (so only Root makes or changes Admins); nobody changes their own role; Root's role never changes; no one can be given `ROOT`. A `DELETED` user's role can be changed like anyone's.

### 5. Post editor
- Writes new posts.
- Edits existing posts, with the fields filled in.
- A plain text editor for now.
- Built 2026-12-17: new posts are written in the feed's expanding field (no `/posts/new`); `/posts/:id/edit` edits your own post.

## Audit logs

- Logs every **create, update and delete** by every role. Reads are not logged.
- Each role sees the logs for its own role and every role below it:
  - Moderators can't see Admin logs.
  - Admins can't see Root logs.
  - Users can't see any logs.
- Also logged: logins, failed logins (with the username tried) and logouts.
- "Its own role" is the actor's role **at the time** of the action (stored on each entry).
- Failed logins have no actor; Admin and Root see them, whether or not the username exists.
- Each entry keeps the changed fields' values before and after (never passwords or image bytes; for images, their type).
- Table (drafted by the AI, approved by me; created on the database by the AI on 2026-12-17 and in `schema.sql`):

```sql
audit_logs
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY
  created_at  DATETIME(3) NOT NULL
  actor_id    INT UNSIGNED NULL  → users.id (ON DELETE RESTRICT); NULL for a failed login
  actor_role  ENUM('USER','MODERATOR','ADMIN','ROOT') NULL   -- role at the time
  action      VARCHAR(50) NOT NULL
  target_id   INT UNSIGNED NULL  → users.id (ON DELETE RESTRICT); the user acted on
  details     JSON NULL          -- { before, after } of changed fields; for a failed login { username }
```

- Actions: `auth.login`, `auth.login_failed`, `auth.logout`, `account.profile.update`, `account.privacy.update`, `account.password.update`, `account.avatar.update`, `account.avatar.delete`, `account.cover.update`, `account.cover.delete`, `users.role.update`, `post.create`, `post.update`, `post.delete`, `comment.create`, `comment.update`, `comment.delete`, `post_reaction.set`, `post_reaction.delete`, `comment_reaction.set`, `comment_reaction.delete`, `share.create` (logged-out shares have no actor: Admin and Root see them, like failed logins). For posts and comments, `target_id` is the content's author, and the post/comment ids are in `details`.

## Profile images

- Stored in MySQL as a `MEDIUMBLOB`.
- Maximum upload: **10 MB**.
- A cover image (`cover_media`, for the profile banner) is stored the same way, with the same limit.
- Each image's MIME type is stored next to it (`profile_media_type`, `cover_media_type`, `VARCHAR(100)`), filled on upload; which types are allowed is checked on upload.
- The frontend loads each image from its own endpoint (`/api/users/:username/avatar`, `/cover`), only when the profile says it's set (`hasAvatar`, `hasCover`).
- The four new columns were added to the existing table by the AI with `ALTER TABLE` on 2026-12-17, at my request; `schema.sql` has them for fresh setups.

---

## Nice-to-haves (after the base app)

- Mobile: the menu at the bottom of the screen, like rnine.dev.
- Sign-up, with each new account approved by an Admin. Admins can also create accounts themselves.
- Threaded comments
- WYSIWYG editor
- More reactions, up to all the basic emojis
- Narrower moderator roles (posts-only, comments-only, reactions-only) that a general Moderator manages

---

## Reference: facts checked during planning

These come from the official docs, read during planning.

- **Seeding MySQL in Docker** ([hub.docker.com/_/mysql](https://hub.docker.com/_/mysql)):
  - The official image runs `.sh`, `.sql`, `.sql.gz`, `.sql.bz2`, `.sql.xz` and `.sql.zst` files from `/docker-entrypoint-initdb.d`, in alphabetical order.
  - They run only when the container starts for the first time. A data directory that already holds a database is left untouched.
  - `MYSQL_ROOT_PASSWORD` is mandatory.
- **BLOB sizes** ([MySQL 8.4 storage requirements](https://dev.mysql.com/doc/refman/8.4/en/storage-requirements.html)):
  - `MEDIUMBLOB` holds up to 16,777,215 bytes (about 16 MB).
  - `BLOB` holds up to 65,535 bytes.
- **Transfer limit** ([MySQL 8.4 server variables](https://dev.mysql.com/doc/refman/8.4/en/server-system-variables.html), [blob.html](https://dev.mysql.com/doc/refman/8.4/en/blob.html)):
  - The server's `max_allowed_packet` defaults to 67,108,864 bytes (64 MB).
  - The client's `max_allowed_packet` also has to be large enough. Not checked yet.
