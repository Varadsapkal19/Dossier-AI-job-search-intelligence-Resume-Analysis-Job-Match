import { useState, useEffect, useRef } from "react";
import {
  FileText, Target, PenLine, Mail, MessageSquare,
  CheckCircle2, AlertTriangle, Loader2, Upload,
  ChevronDown, ChevronUp, Copy, Check, ArrowRight
} from "lucide-react";
import mammoth from "mammoth";

const MODEL = "claude-sonnet-4-6";

async function callClaude(system, userText) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 1000,
      system,
      messages: [{ role: "user", content: userText }],
    }),
  });
  if (!res.ok) throw new Error("Request failed (" + res.status + ")");
  const data = await res.json();
  const text = (data.content || [])
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("\n");
  return text;
}

function parseJSON(raw) {
  if (!raw) return null;
  let clean = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
  try {
    return JSON.parse(clean);
  } catch (e) {}
  const match = clean.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      return JSON.parse(match[0]);
    } catch (e) {}
  }
  return null;
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error("Couldn't read that file."));
    r.readAsText(file);
  });
}
function readFileAsArrayBuffer(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error("Couldn't read that file."));
    r.readAsArrayBuffer(file);
  });
}
function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result.split(",")[1]);
    r.onerror = () => reject(new Error("Couldn't read that file."));
    r.readAsDataURL(file);
  });
}

async function extractPdfText(base64Data) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 1500,
      messages: [{
        role: "user",
        content: [
          { type: "document", source: { type: "base64", media_type: "application/pdf", data: base64Data } },
          { type: "text", text: "Extract all text from this resume exactly as written. Plain text only, no commentary, no markdown formatting." },
        ],
      }],
    }),
  });
  if (!res.ok) throw new Error("Couldn't read the PDF (" + res.status + ")");
  const data = await res.json();
  return (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
}

async function extractResumeFile(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith(".txt") || file.type === "text/plain") {
    return (await readFileAsText(file)).trim();
  }
  if (name.endsWith(".docx")) {
    const buf = await readFileAsArrayBuffer(file);
    const result = await mammoth.extractRawText({ arrayBuffer: buf });
    return (result.value || "").trim();
  }
  if (name.endsWith(".pdf") || file.type === "application/pdf") {
    const base64 = await readFileAsBase64(file);
    return await extractPdfText(base64);
  }
  throw new Error("Unsupported file. Use PDF, DOCX, or TXT.");
}

async function loadStore(key, fallback) {
  try {
    const r = await window.storage.get(key);
    return r ? JSON.parse(r.value) : fallback;
  } catch (e) {
    return fallback;
  }
}
async function saveStore(key, value) {
  try {
    await window.storage.set(key, JSON.stringify(value));
  } catch (e) {}
}

/* ---------------- Signature element: instrument gauge ---------------- */

function polar(cx, cy, r, angleDeg) {
  const a = (angleDeg * Math.PI) / 180;
  return { x: cx + r * Math.cos(a), y: cy - r * Math.sin(a) };
}
function arcPath(cx, cy, r, startAngle, endAngle) {
  const start = polar(cx, cy, r, startAngle);
  const end = polar(cx, cy, r, endAngle);
  const largeArc = Math.abs(startAngle - endAngle) <= 180 ? "0" : "1";
  const sweep = startAngle > endAngle ? "1" : "0";
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} ${sweep} ${end.x} ${end.y}`;
}

function Gauge({ value, label, accent = "var(--amber)" }) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  const cx = 100, cy = 96, r = 78;
  const endAngle = 180 - (v / 100) * 180;
  const ticks = [];
  for (let i = 0; i <= 10; i++) {
    const a = 180 - i * 18;
    const major = i % 5 === 0;
    const outer = polar(cx, cy, r + 4, a);
    const inner = polar(cx, cy, r + 4 - (major ? 10 : 6), a);
    ticks.push(
      <line
        key={i}
        x1={outer.x} y1={outer.y} x2={inner.x} y2={inner.y}
        stroke="var(--muted)" strokeWidth={major ? 2 : 1}
        opacity={major ? 0.6 : 0.3}
      />
    );
  }
  const needleTip = polar(cx, cy, r - 18, endAngle);
  return (
    <div className="flex flex-col items-center select-none">
      <svg viewBox="0 0 200 120" className="w-48 h-auto">
        <path d={arcPath(cx, cy, r, 180, 0)} fill="none" stroke="var(--track)" strokeWidth="10" strokeLinecap="round" />
        <path d={arcPath(cx, cy, r, 180, endAngle)} fill="none" stroke={accent} strokeWidth="10" strokeLinecap="round"
          style={{ transition: "d 0.6s ease" }} />
        {ticks}
        <line x1={cx} y1={cy} x2={needleTip.x} y2={needleTip.y} stroke="var(--ink-light)" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx={cx} cy={cy} r="4" fill="var(--ink-light)" />
      </svg>
      <div className="-mt-2 text-center">
        <span className="font-mono text-4xl font-semibold tracking-tight" style={{ color: "var(--ink-light)" }}>
          {Math.round(v)}
        </span>
        <span className="font-mono text-base ml-0.5" style={{ color: "var(--muted)" }}>/100</span>
      </div>
      <div className="font-mono text-[11px] tracking-[0.18em] uppercase mt-1" style={{ color: "var(--muted)" }}>
        {label}
      </div>
    </div>
  );
}

/* ---------------- small shared pieces ---------------- */

function Stamp({ children, tone = "amber" }) {
  const colors = {
    amber: "var(--amber)", teal: "var(--teal)", rust: "var(--rust)", muted: "var(--muted)",
  };
  return (
    <span
      className="font-mono text-[10px] tracking-[0.14em] uppercase px-2 py-1 border rounded-sm inline-block"
      style={{ color: colors[tone], borderColor: colors[tone], transform: "rotate(-1.5deg)" }}
    >
      {children}
    </span>
  );
}

function PaperPanel({ children, className = "" }) {
  return (
    <div
      className={"rounded-md p-5 sm:p-6 " + className}
      style={{ background: "var(--paper)", color: "var(--ink)", boxShadow: "0 1px 0 rgba(0,0,0,0.2)" }}
    >
      {children}
    </div>
  );
}

function ReceiptList({ items, icon: Icon, tone }) {
  const color = tone === "teal" ? "var(--teal)" : tone === "rust" ? "var(--rust)" : "var(--ink)";
  if (!items || items.length === 0) return null;
  return (
    <ul className="space-y-2">
      {items.map((t, i) => (
        <li key={i} className="flex gap-2 items-start text-sm leading-snug" style={{ color: "var(--ink)" }}>
          <Icon size={15} style={{ color, marginTop: 2, flexShrink: 0 }} />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

function PrimaryButton({ children, onClick, loading, disabled, icon: Icon = ArrowRight }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-sm font-medium text-sm transition-opacity disabled:opacity-40"
      style={{ background: "var(--amber)", color: "var(--bg)" }}
    >
      {loading ? <Loader2 size={16} className="animate-spin" /> : <Icon size={16} />}
      {children}
    </button>
  );
}

function ErrorNote({ message }) {
  if (!message) return null;
  return (
    <div className="flex gap-2 items-start text-sm p-3 rounded-sm" style={{ background: "rgba(193,86,74,0.12)", color: "var(--rust)" }}>
      <AlertTriangle size={16} style={{ marginTop: 1, flexShrink: 0 }} />
      <span>{message}</span>
    </div>
  );
}

function EmptyHint({ children }) {
  return (
    <div className="text-sm p-4 rounded-sm border border-dashed" style={{ borderColor: "var(--muted)", color: "var(--muted)" }}>
      {children}
    </div>
  );
}

function ResumeDropzone({ onText }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fileName, setFileName] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef(null);

  async function handleFile(file) {
    if (!file) return;
    setBusy(true); setError(""); setFileName(file.name);
    try {
      const text = await extractResumeFile(file);
      if (!text) throw new Error("Couldn't find any text in that file.");
      onText(text);
    } catch (e) {
      setError(e.message || "Couldn't read that file.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFile(e.dataTransfer.files?.[0]); }}
        className="flex items-center gap-3 p-4 rounded-sm border border-dashed cursor-pointer"
        style={{
          borderColor: dragOver ? "var(--amber)" : "var(--muted)",
          background: dragOver ? "rgba(217,154,61,0.08)" : "transparent",
        }}
      >
        {busy ? <Loader2 size={18} className="animate-spin" style={{ color: "var(--amber)", flexShrink: 0 }} /> : <Upload size={18} style={{ color: "var(--muted)", flexShrink: 0 }} />}
        <div className="text-sm" style={{ color: "var(--ink-light)" }}>
          {busy ? "Reading " + fileName + "..." : fileName ? "Loaded " + fileName + " — drop another to replace" : "Drop a resume here, or click to browse your device"}
          <div className="text-xs" style={{ color: "var(--muted)" }}>PDF, DOCX, or TXT</div>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx,.txt,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
      </div>
      <ErrorNote message={error} />
    </div>
  );
}

/* ---------------- Tabs ---------------- */

function ResumeAnalysis({ resumeText, setResumeText, result, setResult }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    if (!resumeText.trim()) { setError("Paste your resume text first."); return; }
    setLoading(true); setError("");
    try {
      const system =
        "You are an ATS and resume-quality analysis engine. Respond with ONLY valid minified JSON, " +
        "no markdown fences, no commentary. Schema: " +
        '{"ats_score": number(0-100), "strengths": [string,3-5 items], "issues": [string,3-5 items], "missing_sections": [string]}. ' +
        "Be concise, each string under 18 words.";
      const raw = await callClaude(system, "Resume:\n" + resumeText);
      const parsed = parseJSON(raw);
      if (!parsed) { setError("Couldn't read the response. Try again."); }
      else setResult(parsed);
    } catch (e) {
      setError(e.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid lg:grid-cols-[1.1fr_0.9fr] gap-6">
      <div className="space-y-3">
        <h2 className="font-display text-xl" style={{ color: "var(--ink-light)" }}>Resume Analysis</h2>
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Drop a resume file or paste the text below. The model reads it the way an ATS parser would, then scores it and flags what's missing.
        </p>
        <ResumeDropzone onText={setResumeText} />
        <textarea
          value={resumeText}
          onChange={(e) => setResumeText(e.target.value)}
          placeholder="Paste your full resume text here..."
          rows={14}
          className="paper-input w-full font-mono text-sm p-4 rounded-sm resize-none"
        />
        <PrimaryButton onClick={run} loading={loading} icon={FileText}>Run analysis</PrimaryButton>
        <ErrorNote message={error} />
      </div>

      <div>
        {!result && !loading && (
          <EmptyHint>Results will appear here — an ATS score, strengths, and gaps to fix.</EmptyHint>
        )}
        {result && (
          <PaperPanel>
            <div className="flex flex-col items-center mb-5">
              <Gauge value={result.ats_score} label="ATS Score" accent="var(--amber)" />
            </div>
            <div className="grid sm:grid-cols-2 gap-5">
              <div>
                <div className="font-mono text-[11px] tracking-[0.14em] uppercase mb-2" style={{ color: "var(--teal)" }}>Strengths</div>
                <ReceiptList items={result.strengths} icon={CheckCircle2} tone="teal" />
              </div>
              <div>
                <div className="font-mono text-[11px] tracking-[0.14em] uppercase mb-2" style={{ color: "var(--rust)" }}>Issues</div>
                <ReceiptList items={result.issues} icon={AlertTriangle} tone="rust" />
              </div>
            </div>
            {result.missing_sections && result.missing_sections.length > 0 && (
              <div className="mt-5 pt-4" style={{ borderTop: "1px dashed rgba(0,0,0,0.2)" }}>
                <div className="font-mono text-[11px] tracking-[0.14em] uppercase mb-2" style={{ color: "var(--ink)" }}>Missing sections</div>
                <div className="flex flex-wrap gap-2">
                  {result.missing_sections.map((m, i) => <Stamp key={i} tone="rust">{m}</Stamp>)}
                </div>
              </div>
            )}
          </PaperPanel>
        )}
      </div>
    </div>
  );
}

function JobMatch({ resumeText, jobText, setJobText, result, setResult }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    if (!resumeText.trim()) { setError("Add your resume in the Resume Analysis tab first."); return; }
    if (!jobText.trim()) { setError("Paste a job description to match against."); return; }
    setLoading(true); setError("");
    try {
      const system =
        "You compare a resume against a job description. Respond with ONLY valid minified JSON, no markdown. Schema: " +
        '{"match_score": number(0-100), "matched_skills": [string,up to 8], "missing_skills": [string,up to 8], "summary": string(1-2 sentences)}.';
      const raw = await callClaude(system, "RESUME:\n" + resumeText + "\n\nJOB DESCRIPTION:\n" + jobText);
      const parsed = parseJSON(raw);
      if (!parsed) setError("Couldn't read the response. Try again.");
      else setResult(parsed);
    } catch (e) {
      setError(e.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid lg:grid-cols-[1.1fr_0.9fr] gap-6">
      <div className="space-y-3">
        <h2 className="font-display text-xl" style={{ color: "var(--ink-light)" }}>Job Match</h2>
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Paste a job description. This checks it against the resume from the Resume Analysis tab and shows what overlaps and what's missing.
        </p>
        <textarea
          value={jobText}
          onChange={(e) => setJobText(e.target.value)}
          placeholder="Paste the job description here..."
          rows={14}
          className="paper-input w-full font-mono text-sm p-4 rounded-sm resize-none"
        />
        <PrimaryButton onClick={run} loading={loading} icon={Target}>Check match</PrimaryButton>
        <ErrorNote message={error} />
      </div>
      <div>
        {!result && !loading && <EmptyHint>Match score and the skill overlap will appear here.</EmptyHint>}
        {result && (
          <PaperPanel>
            <div className="flex flex-col items-center mb-5">
              <Gauge value={result.match_score} label="Match Score" accent="var(--teal)" />
            </div>
            {result.summary && <p className="text-sm italic mb-5" style={{ color: "var(--ink)" }}>{result.summary}</p>}
            <div className="grid sm:grid-cols-2 gap-5">
              <div>
                <div className="font-mono text-[11px] tracking-[0.14em] uppercase mb-2" style={{ color: "var(--teal)" }}>Matched</div>
                <div className="flex flex-wrap gap-2">
                  {(result.matched_skills || []).map((s, i) => <Stamp key={i} tone="teal">{s}</Stamp>)}
                </div>
              </div>
              <div>
                <div className="font-mono text-[11px] tracking-[0.14em] uppercase mb-2" style={{ color: "var(--rust)" }}>Missing</div>
                <div className="flex flex-wrap gap-2">
                  {(result.missing_skills || []).map((s, i) => <Stamp key={i} tone="rust">{s}</Stamp>)}
                </div>
              </div>
            </div>
          </PaperPanel>
        )}
      </div>
    </div>
  );
}

function Optimize({ bullets, setBullets, role, setRole, result, setResult }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    if (!bullets.trim()) { setError("Paste a few resume bullet points, one per line."); return; }
    setLoading(true); setError("");
    try {
      const system =
        "You rewrite resume bullet points: stronger action verbs, measurable outcomes, ATS keywords. " +
        "Respond with ONLY valid minified JSON, no markdown. Schema: " +
        '{"rewrites": [{"original": string, "improved": string}], "max 6 items"}.';
      const userText = (role ? "Target role: " + role + "\n\n" : "") + "Bullet points:\n" + bullets;
      const raw = await callClaude(system, userText);
      const parsed = parseJSON(raw);
      if (!parsed) setError("Couldn't read the response. Try again.");
      else setResult(parsed);
    } catch (e) {
      setError(e.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid lg:grid-cols-[1fr_1fr] gap-6">
      <div className="space-y-3">
        <h2 className="font-display text-xl" style={{ color: "var(--ink-light)" }}>Optimize Resume</h2>
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Paste bullet points, one per line. Each gets rewritten with stronger verbs and measurable impact.
        </p>
        <input
          value={role}
          onChange={(e) => setRole(e.target.value)}
          placeholder="Target role (optional) — e.g. AI/ML Engineer"
          className="paper-input w-full text-sm p-3 rounded-sm"
        />
        <textarea
          value={bullets}
          onChange={(e) => setBullets(e.target.value)}
          placeholder={"Built a web app for tracking expenses\nWorked on a team project for college"}
          rows={10}
          className="paper-input w-full font-mono text-sm p-4 rounded-sm resize-none"
        />
        <PrimaryButton onClick={run} loading={loading} icon={PenLine}>Rewrite bullets</PrimaryButton>
        <ErrorNote message={error} />
      </div>
      <div>
        {!result && !loading && <EmptyHint>Before-and-after rewrites will appear here.</EmptyHint>}
        {result && (
          <div className="space-y-3">
            {(result.rewrites || []).map((r, i) => (
              <PaperPanel key={i}>
                <div className="text-sm mb-2 line-through" style={{ color: "var(--muted)" }}>{r.original}</div>
                <div className="text-sm font-medium flex gap-2" style={{ color: "var(--teal-ink)" }}>
                  <CheckCircle2 size={15} style={{ color: "var(--teal)", marginTop: 2, flexShrink: 0 }} />
                  <span>{r.improved}</span>
                </div>
              </PaperPanel>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const LETTER_TYPES = [
  { id: "cover", label: "Cover Letter" },
  { id: "cold", label: "Cold Outreach" },
  { id: "followup", label: "Follow-Up" },
  { id: "thanks", label: "Thank-You" },
];

function Correspondence({ resumeText, jobText, state, setState }) {
  const { type, company, role, result } = state;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  async function run() {
    if (!company.trim() || !role.trim()) { setError("Add a company and role."); return; }
    setLoading(true); setError(""); setCopied(false);
    try {
      const typeLabel = LETTER_TYPES.find((t) => t.id === type)?.label || "Cover Letter";
      const system =
        "Write a concise, professional " + typeLabel + " for a job application. " +
        "Respond with ONLY valid minified JSON, no markdown. Schema: " +
        '{"subject": string, "body": string}. Keep body under 220 words, no placeholders like [Name].';
      const userText =
        "Company: " + company + "\nRole: " + role +
        (resumeText ? "\n\nCandidate resume:\n" + resumeText.slice(0, 2000) : "") +
        (jobText ? "\n\nJob description:\n" + jobText.slice(0, 1500) : "");
      const raw = await callClaude(system, userText);
      const parsed = parseJSON(raw);
      if (!parsed) setError("Couldn't read the response. Try again.");
      else setState((s) => ({ ...s, result: parsed }));
    } catch (e) {
      setError(e.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  function copy() {
    const text = (result?.subject ? "Subject: " + result.subject + "\n\n" : "") + (result?.body || "");
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="grid lg:grid-cols-[1fr_1.1fr] gap-6">
      <div className="space-y-3">
        <h2 className="font-display text-xl" style={{ color: "var(--ink-light)" }}>Cover Letter & Email</h2>
        <div className="flex flex-wrap gap-2">
          {LETTER_TYPES.map((t) => (
            <button
              key={t.id}
              onClick={() => setState((s) => ({ ...s, type: t.id }))}
              className="font-mono text-[11px] tracking-[0.1em] uppercase px-3 py-1.5 rounded-sm border"
              style={{
                borderColor: type === t.id ? "var(--amber)" : "var(--muted)",
                color: type === t.id ? "var(--amber)" : "var(--muted)",
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
        <input
          value={company}
          onChange={(e) => setState((s) => ({ ...s, company: e.target.value }))}
          placeholder="Company name"
          className="paper-input w-full text-sm p-3 rounded-sm"
        />
        <input
          value={role}
          onChange={(e) => setState((s) => ({ ...s, role: e.target.value }))}
          placeholder="Role you're applying for"
          className="paper-input w-full text-sm p-3 rounded-sm"
        />
        <p className="text-xs" style={{ color: "var(--muted)" }}>
          Uses the resume and job description from the earlier tabs, if you've added them.
        </p>
        <PrimaryButton onClick={run} loading={loading} icon={Mail}>Draft it</PrimaryButton>
        <ErrorNote message={error} />
      </div>
      <div>
        {!result && !loading && <EmptyHint>Your drafted letter or email will appear here, ready to copy.</EmptyHint>}
        {result && (
          <PaperPanel className="relative">
            <button
              onClick={copy}
              className="absolute top-4 right-4 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wide px-2 py-1 rounded-sm border"
              style={{ borderColor: "var(--muted)", color: "var(--ink)" }}
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
              {copied ? "Copied" : "Copy"}
            </button>
            {result.subject && (
              <div className="text-sm font-semibold mb-3 pr-20" style={{ color: "var(--ink)" }}>
                Subject: {result.subject}
              </div>
            )}
            <div className="text-sm whitespace-pre-wrap leading-relaxed" style={{ color: "var(--ink)", fontFamily: "var(--font-body)" }}>
              {result.body}
            </div>
          </PaperPanel>
        )}
      </div>
    </div>
  );
}

const QUESTION_CATEGORIES = [
  { id: "technical", label: "Technical" },
  { id: "hr", label: "HR" },
  { id: "resume", label: "Resume-Based" },
];

function InterviewPrep({ resumeText, jobText, state, setState }) {
  const { category, result } = state;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [openIdx, setOpenIdx] = useState(null);

  async function run() {
    if (!resumeText.trim()) { setError("Add your resume in the Resume Analysis tab first."); return; }
    setLoading(true); setError("");
    try {
      const catLabel = QUESTION_CATEGORIES.find((c) => c.id === category)?.label || "Technical";
      const system =
        "Analyze the candidate's complete resume below, then generate likely interview questions, category: " + catLabel + ". " +
        "Base each question on specific details from the resume (projects, skills, experience) and the job description if given. " +
        "Respond with ONLY valid minified JSON, no markdown. Schema: " +
        '{"questions": [{"question": string, "why_asked": string}], "max 6 items"}. Each why_asked under 16 words.';
      const userText = "Resume:\n" + resumeText + (jobText ? "\n\nJob description:\n" + jobText : "");
      const raw = await callClaude(system, userText);
      const parsed = parseJSON(raw);
      if (!parsed) setError("Couldn't read the response. Try again.");
      else { setState((s) => ({ ...s, result: parsed })); setOpenIdx(null); }
    } catch (e) {
      setError(e.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-xl mb-1" style={{ color: "var(--ink-light)" }}>Interview Prep</h2>
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Reads your complete resume from the Resume Analysis tab, plus the job description if you've added one, and asks what you'd actually get asked.
        </p>
      </div>
      <div className="flex flex-wrap gap-2 items-center">
        {QUESTION_CATEGORIES.map((c) => (
          <button
            key={c.id}
            onClick={() => setState((s) => ({ ...s, category: c.id }))}
            className="font-mono text-[11px] tracking-[0.1em] uppercase px-3 py-1.5 rounded-sm border"
            style={{
              borderColor: category === c.id ? "var(--amber)" : "var(--muted)",
              color: category === c.id ? "var(--amber)" : "var(--muted)",
            }}
          >
            {c.label}
          </button>
        ))}
        <PrimaryButton onClick={run} loading={loading} icon={MessageSquare}>Generate questions</PrimaryButton>
      </div>
      <ErrorNote message={error} />
      {!result && !loading && <EmptyHint>Generated questions, with a note on why each gets asked, will appear here.</EmptyHint>}
      <div className="space-y-2">
        {(result?.questions || []).map((q, i) => (
          <PaperPanel key={i} className="!p-0 overflow-hidden">
            <button
              onClick={() => setOpenIdx(openIdx === i ? null : i)}
              className="w-full flex items-center justify-between gap-3 text-left p-4"
            >
              <span className="text-sm font-medium" style={{ color: "var(--ink)" }}>{q.question}</span>
              {openIdx === i ? <ChevronUp size={16} style={{ color: "var(--muted)", flexShrink: 0 }} /> : <ChevronDown size={16} style={{ color: "var(--muted)", flexShrink: 0 }} />}
            </button>
            {openIdx === i && (
              <div className="px-4 pb-4 text-sm" style={{ color: "var(--muted)", borderTop: "1px dashed rgba(0,0,0,0.15)" }}>
                <div className="pt-3"><span className="font-mono text-[11px] tracking-wide uppercase mr-2" style={{ color: "var(--amber)" }}>Why it's asked</span>{q.why_asked}</div>
              </div>
            )}
          </PaperPanel>
        ))}
      </div>
    </div>
  );
}


/* ---------------- App shell ---------------- */

const TABS = [
  { id: "analyze", label: "Resume Analysis", icon: FileText },
  { id: "match", label: "Job Match", icon: Target },
  { id: "optimize", label: "Optimize Resume", icon: PenLine },
  { id: "letter", label: "Cover Letter & Email", icon: Mail },
  { id: "interview", label: "Interview Prep", icon: MessageSquare },
];

export default function App() {
  const [active, setActive] = useState("analyze");
  const [ready, setReady] = useState(false);

  const [resumeText, setResumeText] = useState("");
  const [jobText, setJobText] = useState("");
  const [analyzeResult, setAnalyzeResult] = useState(null);
  const [matchResult, setMatchResult] = useState(null);

  const [bullets, setBullets] = useState("");
  const [optRole, setOptRole] = useState("");
  const [optResult, setOptResult] = useState(null);

  const [letterState, setLetterState] = useState({ type: "cover", company: "", role: "", result: null });
  const [interviewState, setInterviewState] = useState({ category: "technical", result: null });

  useEffect(() => {
    (async () => {
      const [r, j] = await Promise.all([
        loadStore("resume_text", ""),
        loadStore("job_text", ""),
      ]);
      setResumeText(r); setJobText(j);
      setReady(true);
    })();
  }, []);

  useEffect(() => { if (ready) saveStore("resume_text", resumeText); }, [resumeText, ready]);
  useEffect(() => { if (ready) saveStore("job_text", jobText); }, [jobText, ready]);

  const today = new Date();
  const fileDate = today.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }).replace(/\//g, ".");

  return (
    <div className="dossier-root min-h-screen flex flex-col lg:flex-row">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500;600&display=swap');
        .dossier-root {
          --bg: #161B22;
          --panel: #1E2530;
          --paper: #F3EEE2;
          --ink: #2B2A26;
          --ink-light: #ECE8DC;
          --muted: #8D93A0;
          --amber: #D99A3D;
          --teal: #4F9C92;
          --teal-ink: #2A5651;
          --rust: #C1564A;
          --track: rgba(255,255,255,0.08);
          --font-display: 'Space Grotesk', sans-serif;
          --font-body: 'IBM Plex Sans', sans-serif;
          --font-mono: 'IBM Plex Mono', monospace;
          background: var(--bg);
          font-family: var(--font-body);
        }
        .dossier-root .font-display { font-family: var(--font-display); }
        .dossier-root .font-mono { font-family: var(--font-mono); }
        .paper-input {
          background: var(--paper);
          color: var(--ink);
          border: 1px solid rgba(0,0,0,0.15);
        }
        .paper-input::placeholder { color: rgba(43,42,38,0.45); }
        .paper-input:focus-visible, .dossier-root button:focus-visible, .dossier-root a:focus-visible {
          outline: 2px solid var(--amber);
          outline-offset: 2px;
        }
        @media (prefers-reduced-motion: reduce) {
          .dossier-root * { transition: none !important; animation-duration: 0.001ms !important; }
        }
        .tab-active { background: var(--panel); border-left: 2px solid var(--amber); }
      `}</style>

      {/* Sidebar */}
      <aside className="lg:w-60 flex-shrink-0 flex flex-col" style={{ background: "var(--bg)", borderRight: "1px solid rgba(255,255,255,0.06)" }}>
        <div className="p-5 pb-4">
          <div className="font-display text-lg tracking-tight" style={{ color: "var(--ink-light)" }}>Dossier</div>
          <div className="text-[11px] font-mono tracking-wide" style={{ color: "var(--muted)" }}>AI job search intelligence</div>
        </div>
        <nav className="flex lg:flex-col overflow-x-auto lg:overflow-visible px-2 lg:px-0 gap-1 lg:gap-0">
          {TABS.map((t) => {
            const Icon = t.icon;
            const isActive = active === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActive(t.id)}
                className={"flex items-center gap-2.5 text-sm px-4 py-2.5 whitespace-nowrap text-left rounded-sm lg:rounded-none " + (isActive ? "tab-active" : "")}
                style={{ color: isActive ? "var(--ink-light)" : "var(--muted)" }}
              >
                <Icon size={15} />
                {t.label}
              </button>
            );
          })}
        </nav>
        <div className="mt-auto p-5 pt-8 hidden lg:block">
          <div className="font-mono text-[10px] tracking-[0.14em] uppercase" style={{ color: "var(--muted)" }}>
            File opened {fileDate}
          </div>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 p-5 sm:p-8 lg:p-10 max-w-5xl">
        {active === "analyze" && (
          <ResumeAnalysis resumeText={resumeText} setResumeText={setResumeText} result={analyzeResult} setResult={setAnalyzeResult} />
        )}
        {active === "match" && (
          <JobMatch resumeText={resumeText} jobText={jobText} setJobText={setJobText} result={matchResult} setResult={setMatchResult} />
        )}
        {active === "optimize" && (
          <Optimize bullets={bullets} setBullets={setBullets} role={optRole} setRole={setOptRole} result={optResult} setResult={setOptResult} />
        )}
        {active === "letter" && (
          <Correspondence resumeText={resumeText} jobText={jobText} state={letterState} setState={setLetterState} />
        )}
        {active === "interview" && (
          <InterviewPrep resumeText={resumeText} jobText={jobText} state={interviewState} setState={setInterviewState} />
        )}
      </main>
    </div>
  );
}
