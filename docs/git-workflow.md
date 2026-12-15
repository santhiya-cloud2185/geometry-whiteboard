# Git Collaboration Workflow

## Branch Policy

- Work on your assigned feature/developer branch (e.g., `santhiya` or `sushmitha`).
- Do not push directly to `main` unless reviewed/merged according to team agreement.

## Before Committing

1. Check `git status` to ensure no unintended files are staged.
2. Verify `.gitignore` excludes `node_modules/`, `.env*`, and build outputs (`dist/`, `.next/`).
3. Run project checks from the repository root:
   - `npm run typecheck`
   - `npm run lint`
   - `npm run build`
