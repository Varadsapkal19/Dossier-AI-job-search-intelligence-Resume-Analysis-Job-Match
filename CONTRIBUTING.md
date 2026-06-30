# Contributing to Dossier

Thanks for considering a contribution.

## Getting set up

```bash
git clone https://github.com/Varadsapkal19/dossier.git
cd dossier
npm install
cp .env.example .env   # add your ANTHROPIC_API_KEY
npm run dev
```

## Project structure

```
src/App.jsx       all UI + feature logic (single-file by design — see README)
api/claude.js      serverless proxy that holds the API key server-side
```

## Making a change

1. Fork the repo and create a branch off `main`: `git checkout -b feature/short-description`
2. Keep changes scoped — one feature or fix per PR makes review faster
3. Test locally with `npm run dev` before opening a PR
4. Open a PR with a short description of what changed and why

## Code style

- Functional components, hooks only (no class components)
- Tailwind utility classes for layout; CSS variables (defined in the `<style>` block in `App.jsx`) for the color palette — don't hardcode hex values inline
- Every async action should have a loading state and an error state — see existing tabs (`ResumeAnalysis`, `JobMatch`, etc.) for the pattern
- LLM-facing prompts go through `callClaude()` and expect strict JSON back — if you add a new feature, follow the existing schema-in-system-prompt pattern and reuse `parseJSON()` for the fallback parsing

## Reporting bugs

Open an issue with steps to reproduce, what you expected, and what happened instead. Screenshots help if it's a rendering issue.

## What's out of scope for a quick PR

Swapping the AI provider, adding a database, or adding auth are bigger architectural changes — open an issue to discuss before sinking time into a PR like that.
