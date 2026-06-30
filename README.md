# Dossier

AI job search intelligence — one app, six tools, all sharing the same resume context.

Upload a resume once and reuse it for ATS scoring, job-description matching, bullet-point optimization, cover letter and email drafting, and interview question prep — without re-entering anything between tabs.

## Features

- **Resume analysis** — ATS score out of 100, strengths, issues, and missing sections from a single structured analysis pass
- **Job match** — paste a job description, get a match percentage plus matched and missing skills against the resume already in context
- **Resume optimizer** — paste bullet points, get each rewritten with stronger verbs, measurable outcomes, and ATS keywords
- **Cover letter & email** — four message types (cover letter, cold outreach, follow-up, thank-you), drafted from whatever resume and job-description context already exists
- **Interview prep** — technical, HR, or resume-based questions, each grounded in specific details from the resume, with a one-line note on why it gets asked
- **File upload** — drag and drop or browse for a resume in PDF, DOCX, or plain text; each format is parsed differently (see Architecture)

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React 18 + Vite |
| Styling | Tailwind CSS + custom CSS variables for the color system |
| AI | [Claude](https://www.anthropic.com) (`claude-sonnet-4-6`) via the Messages API |
| DOCX parsing | [mammoth.js](https://github.com/mwilliamson/mammoth.js) (client-side) |
| PDF parsing | Claude's native document understanding — no PDF.js dependency |
| Icons | [lucide-react](https://lucide.dev) |
| Persistence | `localStorage` (resume and job-description text survive a refresh) |
| API key handling | A serverless proxy (`api/claude.js`) keeps the key server-side; the browser never sees it |

## Getting started

```bash
git clone https://github.com/Varadsapkal19/dossier.git
cd dossier
npm install
cp .env.example .env
```

Add your key to `.env`:

```
ANTHROPIC_API_KEY=sk-ant-...
```

Run it:

```bash
npm run dev
```

Open `http://localhost:5173`.

> The dev server alone won't run `api/claude.js` — that's a serverless function, not a Vite route. For local end-to-end testing including the proxy, run with the [Vercel CLI](https://vercel.com/docs/cli) instead: `npx vercel dev`. For a quick frontend-only check, you can temporarily point `callClaude`/`extractPdfText` in `src/App.jsx` at a local Express route instead.

## Deploying

The repo is structured for [Vercel](https://vercel.com): push to GitHub, import the repo in Vercel, add `ANTHROPIC_API_KEY` as an environment variable in the project settings, and deploy. `api/claude.js` is picked up automatically as a serverless function.

Deploying elsewhere (Netlify, Cloudflare, your own server)? Keep the same shape — a server-side endpoint that holds the API key and forwards requests to `https://api.anthropic.com/v1/messages` — and update the fetch URLs in `src/App.jsx` (`callClaude` and `extractPdfText`) to match.

## Architecture notes

**Shared state, not per-feature state.** `resumeText` and `jobText` live in the top-level `App` component and get passed down to every tab. The product only works if uploading a resume once means every other feature can use it immediately — that's the actual design thesis, not just a code-organization choice.

**Structured output from an LLM.** Every analytical feature needs Claude to return data the UI can render, not prose. Each call uses a system prompt that specifies an exact JSON schema and forbids markdown fences or commentary. `parseJSON()` on the client strips fences if they slip through anyway, then falls back to regex-extracting the first `{...}` block if the response still isn't clean JSON — a model occasionally wraps JSON in a sentence even when told not to, and the app degrades gracefully instead of throwing.

**Three file-ingestion paths for one feature.** `.txt` reads directly via `FileReader`. `.docx` is parsed client-side with mammoth. `.pdf` has no reliable client-side text-extraction library for real-world resume layouts, so the raw file is base64-encoded and sent to Claude as a `document` content block with a transcription instruction — reusing the same model already in use elsewhere instead of adding a parsing dependency.

**No database.** Resume and job-description text persist in `localStorage`, scoped to the browser. There's no multi-user concept yet — see Roadmap.

## Roadmap / known limitations

- ATS scoring reflects the model's judgment, not a benchmark against real ATS systems — useful as directional feedback, not a guarantee
- Persistence is per-browser; there's no account system, so data doesn't follow you across devices
- No caching — re-running analysis on the same resume re-calls the API every time
- JSON reliability currently relies on prompt-engineered schemas with a parsing fallback; a production version should move to native structured outputs / tool use

## License

MIT — see [LICENSE](./LICENSE).

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).
