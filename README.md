# <!-- TODO: App name -->

<!-- TODO: One or two sentences: what the app does and who it is for. -->

Full Stack Developer exam submission: a React frontend (`umpisa-test-fe`) and
a NestJS API (`umpisa-test-be`).

---

## Quick start

<!-- TODO: Once Docker is set up, make this the first option.
     The exam fails the submission if it can't be run out of the box, so keep this section accurate. -->

### Option A: Docker (recommended)

```bash
docker compose up --build
```

| Service  | URL                   |
|----------|-----------------------|
| Frontend | http://localhost:5173 |
| API      | http://localhost:3000 |

### Option B: Run locally

**Prerequisites:** Node.js <!-- TODO: minimum version --> (developed on v26.3.0), npm.

The repo is an npm-workspaces monorepo run with Turborepo. Both commands run from the repo root.

```bash
npm install    # installs both apps (one lockfile at the root)
npm run dev    # starts both: frontend http://localhost:3000, API http://localhost:3001 (with the DB tunnel)
```

The API needs `umpisa-test-be/.env` (see `umpisa-test-be/.env.sample`) and the frontend `umpisa-test-fe/.env` (see `umpisa-test-fe/.env.sample`).

Other root commands: `npm run build`, `npm run lint`, `npm test` (each runs the script of the same name in both apps).

### Demo login

| Username / Email | Password |
|------------------|----------|
| <!-- TODO -->    | <!-- TODO --> |

<!-- TODO: Explain how the demo user is created (seeded on startup? sign-up screen?). -->

---

## Features

<!-- TODO: Describe the login flow and the 2 workflows / 4 screens. -->

### Login
- <!-- TODO -->

### Workflow 1: <!-- TODO: name -->
1. <!-- TODO: screen → action → result -->

### Workflow 2: <!-- TODO: name -->
1. <!-- TODO -->

### Extras
<!-- TODO: Delete any you don't do. -->
- [ ] Dockerized
- [ ] Push notifications
- [ ] Page analytics

<!-- TODO: Screenshots or a GIF help the reviewer a lot. -->

---

## Tech stack

| Layer    | Choice |
|----------|--------|
| Frontend | React 19, TypeScript, Vite <!-- TODO: router, state management, UI library --> |
| Backend  | NestJS 12, TypeScript (ESM) <!-- TODO: auth, validation --> |
| Database | <!-- TODO --> |
| Testing  | Vitest (API) <!-- TODO: frontend test setup --> |
| Tooling  | ESLint (FE), oxlint + Prettier (BE) |

<!-- TODO: A short "Why these choices" paragraph shows reviewers your reasoning. -->

---

## Project structure

```
umpisa-test/
├── umpisa-test-fe/        # React + Vite frontend
│   └── src/
│       └── ...            # TODO: describe folders (components/, pages/, hooks/, services/, store/ ...)
├── umpisa-test-be/        # NestJS API
│   ├── src/
│   │   └── ...            # TODO: describe modules (auth/, users/, ...)
│   └── test/              # e2e tests
└── AI_DISCLOSURE.md       # Where and how AI was used
```

---

## API

<!-- TODO: List endpoints, or link to Swagger (e.g. http://localhost:3000/docs) if you add @nestjs/swagger. -->

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST   | <!-- TODO --> | No  | <!-- TODO --> |

---

## Testing

```bash
# API
cd umpisa-test-be
npm test              # unit tests
npm run test:e2e      # end-to-end tests
npm run test:cov      # coverage

# Frontend
cd umpisa-test-fe
# TODO: npm test  (once a test runner is added)
```

---

## Environment variables

| Variable | App | Default | Description |
|----------|-----|---------|-------------|
| `API_PORT` | API | `3001` | Port the API listens on |
| <!-- TODO --> | | | |

---

## Design decisions & trade-offs

<!-- TODO: Brief notes on architecture, state management approach, component reuse,
     and anything you'd do differently with more time. -->

---

## AI usage disclosure

AI (Claude Code) was used during this exam. See [AI_DISCLOSURE.md](AI_DISCLOSURE.md)
for which parts it helped with.
