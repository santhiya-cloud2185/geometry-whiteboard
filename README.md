# Geometry Whiteboard

An interactive, AI-powered Geometry Whiteboard web application designed for online education. Built with **Next.js**, **Fabric.js**, **Express**, **Model Context Protocol (MCP)**, and **PostgreSQL**, it provides students and teachers with a digital space to draw geometric figures, explore mathematical concepts, generate realistic illustrations, and save persistent work.

---

## Features

### 1. Interactive Whiteboard
- Freehand pen/pencil drawing, shapes (circle, rectangle, triangle, polygon, line), and text annotations.
- Partial and object eraser, undo/redo history, PNG export, and fullscreen mode.
- Non-overlapping automatic placement (`placeNonOverlappingObjects`) for AI-generated geometry shapes, images, and lesson blocks.

### 2. Geometry Instruments
- Compass, Ruler, Protractor, and Set Square.
- 2D and 3D geometric shapes.
- Manual angle drawing using a specified angle value, angle measurement, and ray drawing.

### 3. Ask AI Assistant (Three-Mode Architecture)
- **Geometry Mode**: Deterministic geometry engine + MCP tools (`draw_circle`, `draw_rectangle`, `draw_triangle`, `draw_polygon`, `draw_line`, `draw_text`) preserving exact dimensions and measurements.
- **Realistic Drawing Mode**: Provider-independent `ImageGenerationRegistry` powered by **Cloudflare Workers AI** (`@cf/black-forest-labs/flux-1-schnell`) with **Google Gemini** (`gemini-2.5-flash-image`) support, inserting clean, selectable `FabricImage` objects via `draw_image`.
- **Learning Mode**: Conversational explanations via **Google Gemini** or **Groq** rendered directly onto the whiteboard in natural handwriting typography (`Patrick Hand` & `Kalam`).
- **Contextual Chat Editing**: Natural-language follow-ups (`"Remove it"`, `"Delete the last one"`, `"Give all steps"`, `"Undo"`).

### 4. Voice Assistance
- Browser Web Speech API voice input supporting **English (India)** (`en-IN`) and **Tamil (India)** (`ta-IN`).

### 5. Whiteboard Management & Persistence
- Session-cookie authentication (`requireAuth`).
- **Save**, **My Work**, and **+ New Board** backed by PostgreSQL (`whiteboard_work` and `users` tables).

### 6. AI Settings (Per-User Provider Configuration)
- Configure AI provider credentials directly from the **Settings** button in the top toolbar:
  - **Google Gemini**: Conversational explanations, step-by-step geometry help, and optional realistic illustrations.
  - **Groq**: Fast conversational AI responses for Learning Mode and geometry questions.
  - **Cloudflare Workers AI**: Realistic drawing generation (`FLUX.1 Schnell`).
- Credentials are isolated per authenticated user, masked in the UI, and never exposed in API responses, logs, or browser storage.
- **Note on storage**: User-entered credentials are stored **temporarily in memory** on the backend and reset when the server restarts. Server `.env` variables remain active as fallbacks.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| Frontend | Next.js 15, React, TypeScript, Tailwind CSS |
| Drawing Engine | Fabric.js |
| Backend | Node.js, Express.js, TypeScript, MCP |
| Database | PostgreSQL |
| AI Integration | Google Gemini, Groq, Cloudflare Workers AI (FLUX.1 Schnell) |
| Shared Types | TypeScript (`@geometry-whiteboard/shared`) |
| Monorepo | npm Workspaces |

---

## Project Structure

```text
geometry-whiteboard/
├── client/             # Next.js 15 + React + Tailwind + Fabric.js frontend
├── server/             # Express + MCP server + AI Orchestrator + PostgreSQL store
├── shared/             # Shared TypeScript types (WhiteboardAction, AskAiMode, etc.)
├── docs/               # Project documentation
├── package.json        # npm workspaces and scripts
└── tsconfig.base.json
```

---

## Prerequisites

- **Node.js** `>= 20.0.0`
- **npm** `>= 10.0.0` (on Windows PowerShell, use `npm.cmd` if execution policy blocks `npm`)
- **PostgreSQL** database (local or hosted)

---

## Environment Configuration

Create `server/.env` (from `server/.env.example`) with the required backend variables:

```env
PORT=4000
CLIENT_ORIGIN=http://localhost:3000
DATABASE_URL=postgresql://user:password@localhost:5432/geometry_whiteboard
SESSION_SECRET=your-session-secret

# Optional: Conversational AI Providers (can also be configured per-user in Settings)
GEMINI_API_KEY=your-gemini-api-key
GROQ_API_KEY=your-groq-api-key

# Optional: Image Generation (Cloudflare Workers AI - FLUX.1 Schnell)
CLOUDFLARE_ACCOUNT_ID=your-cloudflare-account-id
CLOUDFLARE_API_TOKEN=your-cloudflare-api-token
# Optional:
# IMAGE_GENERATION_PROVIDER=cloudflare
# JSON_BODY_LIMIT=25mb
```

Create `client/.env.local` (from `client/.env.example`):

```env
NEXT_PUBLIC_API_URL=http://localhost:4000
```

> **Important:** Never commit `.env` files, API keys, passwords, or other secrets.

---

## Getting Started

1. **Clone the repository**

   ```bash
   git clone https://github.com/santhiya-cloud2185/geometry-whiteboard.git
   cd geometry-whiteboard
   ```

2. **Install dependencies**

   ```bash
   npm install
   ```

3. **Build the shared package**

   ```bash
   npm run build:shared
   ```

4. **Run PostgreSQL migrations**

   ```bash
   npm --workspace=server run db:migrate
   ```

5. **Start development servers**

   ```bash
   npm run dev
   ```

   - Frontend: `http://localhost:3000`
   - Backend: `http://localhost:4000`

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Run client and server in development mode |
| `npm run build` | Build `shared`, `server`, and `client` |
| `npm run build:shared` | Build `@geometry-whiteboard/shared` |
| `npm run typecheck` | Run TypeScript typechecking across all workspaces |
| `npm run lint` | Run ESLint across all workspaces |
| `npm --workspace=server run db:migrate` | Apply PostgreSQL schema migrations |

---

## MCP Integration & Available Tools

The backend exposes whiteboard actions through the **Model Context Protocol (MCP)** (`server/src/mcp/`) and validates all tool calls via Zod schemas (`whiteboardZodSchemas.ts`):

- `draw_circle`, `draw_rectangle`, `draw_triangle`, `draw_polygon`, `draw_line`, `draw_text`
- `draw_freehand`, `draw_path`, `fill_shape`
- `draw_image` (for realistic AI-generated illustrations)
- `erase`, `undo`, `redo`, `clear_canvas`

---

## Deployment Overview

- **Frontend (`client/`)**: Deployable to **Vercel** (Next.js 15). Set `NEXT_PUBLIC_API_URL` to your backend URL.
- **Backend (`server/`)**: Deployable to **Render** or any Node.js `>= 20` host. Set `CLIENT_ORIGIN`, `DATABASE_URL`, `SESSION_SECRET`, and your AI/image provider keys, and run `npm --workspace=server run db:migrate`.

---

## Documentation

- [Architecture Overview](docs/architecture.md)
- [Git Collaboration Workflow](docs/git-workflow.md)
- [Contributing Guide](CONTRIBUTING.md)
- [Security Policy](SECURITY.md)

## License

This project is licensed under the **MIT License** — see [LICENSE](LICENSE) for details.
