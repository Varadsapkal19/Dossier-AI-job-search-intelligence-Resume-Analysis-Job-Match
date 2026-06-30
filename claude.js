// Vercel-style serverless function: api/claude.js -> POST /api/claude
//
// Keeps the Anthropic API key on the server. The browser never sees it —
// it calls this endpoint, and this endpoint calls Anthropic.
//
// Deploying somewhere other than Vercel? Adapt the handler signature to
// your platform (Netlify functions, Cloudflare Workers, an Express route,
// etc.) — the forwarding logic below stays the same.

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    res.status(500).json({ error: "ANTHROPIC_API_KEY is not set on the server" });
    return;
  }

  try {
    const upstream = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(req.body),
    });

    const data = await upstream.json();
    res.status(upstream.status).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message || "Upstream request failed" });
  }
}
