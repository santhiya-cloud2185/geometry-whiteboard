# Contributing to Geometry Whiteboard

Thank you for your interest in contributing to Geometry Whiteboard!

## Getting Started

1. Fork the repository and clone your fork locally.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Build the shared types package:
   ```bash
   npm run build:shared
   ```
4. Create your feature branch from `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```

## Development Guidelines

- Keep changes focused and modular across `client/`, `server/`, and `shared/`.
- Never commit `.env` files, API keys, OAuth secrets, or database credentials.
- Run typechecking and linting before opening a pull request:
  ```bash
  npm run typecheck
  npm run lint
  ```
- Open a pull request against `main` with a clear description of your changes.
