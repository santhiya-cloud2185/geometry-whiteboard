# Geometry Whiteboard

Interactive Geometry Whiteboard Web Application for an online education academy.

## Monorepo Structure

```text
geometry-whiteboard/
├── client/        # Next.js, React, TypeScript, Tailwind CSS frontend
├── server/        # Node.js, Express.js, TypeScript backend API
├── shared/        # Shared TypeScript types (@geometry-whiteboard/shared)
├── docs/          # Project documentation
├── package.json   # npm workspaces & root scripts
└── tsconfig.base.json
```

## Prerequisites

- **Node.js**: `>= 20.0.0` (verified on `v22.20.0`)
- **npm**: `>= 10.0.0`

> **Windows PowerShell note:** If PowerShell execution policy blocks `npm`, use `npm.cmd` (for example `npm.cmd install`) or run commands from Command Prompt / Git Bash.

## Installation

Install all workspace dependencies from the repository root:

```bash
npm install
```

## Environment Variables

Optional local environment files can be created from the provided examples:

- `client/.env.local` (see `client/.env.example`):
  - `NEXT_PUBLIC_API_URL=http://localhost:4000`
- `server/.env` (see `server/.env.example`):
  - `PORT=4000`
  - `CLIENT_ORIGIN=http://localhost:3000`
  - `NODE_ENV=development`

Never commit `.env`, `.env.*`, secrets, `node_modules`, or build outputs.

## Running in Development

Start both the frontend (`http://localhost:3000`) and backend (`http://localhost:4000`) concurrently from the root:

```bash
npm run dev
```

Or run each workspace individually:

```bash
npm run dev:client
npm run dev:server
```

## Verification & Quality Checks

Run type checking, linting, and production builds across all workspaces:

```bash
npm run typecheck
npm run lint
npm run build
```

Verify the backend health-check endpoint while the server is running:

```bash
curl http://localhost:4000/api/health
```

Expected response (`200 OK`):

```json
{
  "status": "ok",
  "service": "geometry-whiteboard-server",
  "timestamp": "2026-12-15T16:50:00.000Z",
  "uptimeSeconds": 1,
  "environment": "development"
}
```

## Documentation

- [Architecture Overview](docs/architecture.md)
- [Git Collaboration Workflow](docs/git-workflow.md)
