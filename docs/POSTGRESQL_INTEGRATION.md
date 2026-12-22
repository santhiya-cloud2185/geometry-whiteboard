# Geometry Whiteboard – PostgreSQL Integration Guide

## 1. Environment Setup

### Local PostgreSQL
1. Install PostgreSQL locally and create a database (e.g. `geometry_whiteboard`).
2. In `server/.env`, set:
   ```env
   DATABASE_URL=postgresql://postgres:your_password@localhost:5432/geometry_whiteboard
   ```

### Render Production / Staging
1. In the Render dashboard, open `geometry-whiteboard-db` and copy the **Internal Database URL**.
2. In your Render backend service environment variables, set `DATABASE_URL` to that Internal Database URL.
3. SSL is enabled automatically in production (`NODE_ENV=production`) or when `DATABASE_URL` includes `render.com` or `sslmode=require`.

## 2. Running Migrations

Run the SQL migration runner from the repository root:
```bash
npm --workspace=server run db:migrate
```
This applies `server/src/db/migrations/*.sql` idempotently and records applied files in `schema_migrations`.

## 3. Health Check

Send a `GET` request to `/api/health`:
- `200 OK` with `{ "status": "ok", "database": { "ok": true }, ... }` when PostgreSQL is reachable.
- `503 Service Unavailable` with `{ "status": "degraded", "database": { "ok": false }, ... }` when PostgreSQL is unreachable.

## 4. Backup and Restore

```bash
# Backup
pg_dump "$DATABASE_URL" -Fc -f geometry_whiteboard_backup.dump

# Restore
pg_restore --no-owner --no-acl -d "$DATABASE_URL" geometry_whiteboard_backup.dump
```

## 5. Whiteboard & Conversation APIs

All `/api/whiteboards` endpoints require an authenticated session cookie (`gw_session`) and enforce `user_id` ownership.

- `POST /api/whiteboards` — Create a saved whiteboard (`{ title?, canvasState? }`) → `201 { whiteboard }`
- `GET /api/whiteboards` — List current user's whiteboards → `200 { whiteboards }`
- `GET /api/whiteboards/:id` — Get one whiteboard (including `canvasState` JSONB) → `200 { whiteboard }`
- `PUT /api/whiteboards/:id` — Update `title` and/or `canvasState` → `200 { whiteboard }`
- `DELETE /api/whiteboards/:id` — Delete a whiteboard → `200 { success: true }`
- `POST /api/whiteboards/:id/messages` — Save a message (`{ role: 'user' | 'assistant' | 'system', content }`) → `201 { message }`
- `GET /api/whiteboards/:id/messages` — Retrieve conversation history → `200 { conversationId, messages }`
