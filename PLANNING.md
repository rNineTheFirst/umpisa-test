# Planning

Decisions made so far for the exam app. Items marked **Deferred** are not decided yet.

---

## The app

- A blog for developers, with posts, comments and reactions.
- Creating posts, comments and reactions requires being logged in.

## Tech

| Part | Decision |
|------|----------|
| Frontend | React + Vite + TypeScript (`umpisa-test-fe`) |
| Backend | NestJS + TypeScript (`umpisa-test-be`) |
| Database | MySQL |
| Tests | Vitest in both apps |
| Containers | Three: frontend, backend, database |

**If graders don't use Docker:** the database runs on my own server, with a small part of the server open just for it. The frontend and backend can run with or without Docker.

**Deferred:** which MySQL client library the backend uses.

## Testing

- Vitest in both apps.
- At least one page gets tests I write by hand. The AI generates the rest.
- **Deferred:** when and how the tests get written.

---

## Accounts

- People create their own account (sign-up is part of the base app).
- A backend script creates the root admin account.

## Roles

Order, highest first: **Root → Admin → Moderator → User**. Each role has every permission of the roles below it.

| Permission | User | Moderator | Admin | Root |
|---|:-:|:-:|:-:|:-:|
| Create, read, edit, delete **own** posts, comments, reactions | ✓ | ✓ | ✓ | ✓ |
| Read others' posts, comments, reactions | ✓ | ✓ | ✓ | ✓ |
| Delete others' posts, comments, reactions (not Admin's or Root's) | | ✓ | ✓ | ✓ |
| Delete Admins' posts, comments, reactions | | | ✓ | ✓ |
| Delete Root's posts, comments, reactions | | | | ✓ (own only) |
| Change roles below Admin | | | ✓ | ✓ |
| Change an Admin's role | | | | ✓ |
| Promote someone to Admin | | | | ✓ |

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

## Visibility

- Each profile is **public** or **private**, set on the settings page.
- A post takes the visibility of its author's profile.
- Comments and reactions take the visibility of the post they're on.
- Public profiles and posts can be seen by anyone, logged in or not.
- Private profiles and posts:
  - can be seen only by logged-in users, including through a direct link
  - never appear in the feed (newest or trending).

---

## Screens

Login and sign-up come in addition to these.

### 1. Feed
- Sorted by **newest** or **trending**.
- **Deferred:** the trending formula.

### 2. Post page
- One blog post per page.

### 3. Profile
- Any user can visit other users' profiles (subject to the visibility rules above).
- **Left, 25% of width:** profile image (or a default image), name, bio, role.
- **Right, 75% of width:** tabs for the user's posts, comments and reactions.

### 4. Settings
- Edit everything shown on the profile, except the role.
- Change password.
- Public / private profile toggle.
- **Dashboard tab** (higher roles only), with a nav bar on the left:
  - **Users:** for changing roles. Hidden from Moderators.
  - **Audit logs**

### 5. Post editor
- Writes new posts.
- Edits existing posts, with the fields filled in.
- A plain text editor for now.

## Audit logs

- Logs every **create, update and delete** by every role. Reads are not logged.
- Each role sees the logs for its own role and every role below it:
  - Moderators can't see Admin logs.
  - Admins can't see Root logs.
  - Users can't see any logs.

## Profile images

- Stored in MySQL as a `MEDIUMBLOB`.
- Maximum upload: **10 MB**.

---

## Nice-to-haves (after the base app)

- Threaded comments
- Account creation with a temporary password the user must change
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
