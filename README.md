# Geometry Whiteboard

An interactive, AI-powered Geometry Whiteboard designed for online education. It provides students with a digital space to draw geometric figures, explore mathematical concepts, plot graphs, and learn with AI assistance.

## Features

### 1. Interactive Whiteboard
- Draw using a pen and erase content.
- Create and edit geometric shapes.
- Select, move, and style objects.
- Undo and redo actions.
- Clear the canvas and manage whiteboards.
- Export whiteboard work.

### 2. Geometry Instruments
- Compass
- Ruler
- Protractor
- Set square
- 2D and 3D geometric shapes
- Manual angle drawing using a specified angle value.
- Angle measurement and ray drawing.

### 3. AI Learning Assistant
- AI-powered educational assistance.
- Geometry explanations and learning support.
- Realistic drawing and learning modes.
- AI-assisted mathematical graph plotting.
- Graphs rendered as editable whiteboard objects.

### 4. Voice Assistance
- Voice input and text-to-speech support.
- English and Tamil language options.

### 5. Whiteboard Management
- Create new whiteboards.
- Save and open previous work.
- Manage saved whiteboard sessions.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Styling | Tailwind CSS |
| Drawing Engine | Fabric.js |
| Backend | Node.js, Express.js, TypeScript |
| Database | PostgreSQL |
| AI Integration | Google Gemini |
| Shared Types | TypeScript |
| Development | npm Workspaces |

## Project Structure

```text
geometry-whiteboard/
├── client/        # Frontend application
├── server/        # Backend API and AI services
├── shared/        # Shared TypeScript types
├── docs/          # Project documentation
├── package.json   # npm workspaces and scripts
└── tsconfig.base.json
```

## Prerequisites

- Node.js >= 20
- npm >= 10

For Windows PowerShell, use `npm.cmd` if execution policy blocks npm commands.

## Installation

Clone the repository:

```bash
git clone https://github.com/santhiya-cloud2185/geometry-whiteboard.git
cd geometry-whiteboard
```

Install dependencies:

```bash
npm install
```

## Environment Configuration

Create local environment files using the provided examples:

- `client/.env.local` from `client/.env.example`
- `server/.env` from `server/.env.example`

Configure the required local development values and API credentials separately.

**Important:** Never commit environment files, API keys, passwords, or other secrets.

## Running the Application

Start the frontend and backend together:

```bash
npm run dev
```

Or start them separately:

```bash
npm run dev:client
npm run dev:server
```

Default local URLs:

- Frontend: http://localhost:3000
- Backend: http://localhost:4000

## Verification

Run the following commands from the project root:

```bash
npm run typecheck
npm run lint
npm run build
```

Check backend health:

```bash
curl http://localhost:4000/api/health
```

## Documentation

- [Architecture Overview](docs/architecture.md)
- [Git Collaboration Workflow](docs/git-workflow.md)

## Development Branch

The project uses Git for version control and collaboration.

The `sushmitha` branch contains the frontend and related feature development work.

Always verify your current branch before committing or pushing changes.

## Security

- Keep API credentials private.
- Never commit `.env` files.
- Use local development credentials for local testing.
- Do not expose production secrets in source code or documentation.

## License

Add the project's applicable license information here.
