# Architecture Overview

This repository is structured as an **npm workspaces** monorepo for the Interactive Geometry Whiteboard Web Application.

## Workspaces

### `client/` (`@geometry-whiteboard/client`)
- **Stack:** Next.js (App Router), React, TypeScript, Tailwind CSS.
- **Role:** Provides the classroom web interface and consumes shared types from `@geometry-whiteboard/shared`.
- **Current Scope:** Clean landing page (`Geometry Whiteboard`) and non-blocking backend health indicator.

### `server/` (`@geometry-whiteboard/server`)
- **Stack:** Node.js, Express.js, TypeScript (`tsx` for local watch mode).
- **Role:** Exposes REST API endpoints and CORS configuration for the frontend.
- **Current Scope:** `GET /api/health` returning a typed `HealthCheckResponse` and a JSON `404` handler.

### `shared/` (`@geometry-whiteboard/shared`)
- **Stack:** TypeScript.
- **Role:** Single source of truth for cross-workspace contracts (such as `HealthCheckResponse` and `ApiErrorResponse`).

### `docs/`
- Project architecture and collaboration documentation.

## Planned Future Phases (Not Yet Implemented)

- Interactive geometry drawing tools and canvas engine
- Real-time classroom synchronization (Socket.IO)
- Persistent storage (PostgreSQL)
