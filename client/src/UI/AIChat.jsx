import { useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowUp,
  Bot,
  Check,
  ChevronDown,
  Clock3,
  Copy,
  Cpu,
  Expand,
  FileText,
  History,
  Paperclip,
  Search,
  Sparkles,
  Timer,
  X,
} from "lucide-react";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const MAX_ATTACHMENT_CHARS = 15000;
const AVAILABLE_MODELS = [
  {
    id: "openai/gpt-oss-20b",
    name: "GPT-OSS 20B",
    description: "Default model configured for the Groq backend",
  },
  {
    id: "openai/gpt-oss-120b",
    name: "GPT-OSS 120B",
    description: "Larger model for detailed responses",
  },
  {
    id: "qwen/qwen3.8-27b",
    name: "Qwen 3.8 27B",
    description: "Alternative model for detailed answers",
  },
];

function normalizeExecution(record) {
  if (!record) return null;
  return {
    ...record,
    actual_model: record.generation_model,
    generation_status: "completed",
    evaluation: {
      status: record.evaluation_status || "inconclusive",
      is_hallucination: record.is_hallucination ?? null,
      explanation: record.explanation || "No evaluation explanation was returned.",
      confidence: record.confidence ?? null,
    },
    metrics: {
      duration_ms: record.duration_ms ?? null,
      estimated_cost_usd: record.estimated_cost_usd ?? null,
      total_tokens: record.total_tokens ?? null,
    },
  };
}

function formatDateTime(value) {
  if (!value) return "Unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unavailable";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatDuration(value) {
  return value == null ? "Unavailable" : `${(value / 1000).toFixed(2)}s`;
}

function formatCost(value) {
  return value == null ? "Unavailable" : `$${Number(value).toFixed(4)}`;
}

function errorMessage(error, fallback) {
  if (typeof error?.detail === "string") return error.detail;
  if (Array.isArray(error?.detail)) {
    return error.detail.map((item) => item.msg || "Invalid request").join("; ");
  }
  if (typeof error?.message === "string") return error.message;
  return fallback;
}

async function apiFetch(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
      },
    });
  } catch {
    throw { detail: `Could not reach the API at ${API_BASE}. Start the FastAPI server and check its URL.` };
  }

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }
  if (!response.ok) throw data || { detail: `Request failed (${response.status}).` };
  return data;
}

async function copyToClipboard(value) {
  if (!value) return false;
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

function TelemetryPill({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-1.5 rounded-full border border-[#dfe3ea] bg-white px-2.5 py-1 text-[11px] text-[#5f6672]">
      <Icon size={13} className="text-[#6b7380]" />
      <span className="font-medium">{label}</span>
      <span className="font-semibold text-[#2f3640]">{value}</span>
    </div>
  );
}

function SectionHeader({ icon: Icon, title, rightSlot, expanded, onToggle }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[#e9ecf2] px-4 py-2.5">
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6f7784]">
        <Icon size={14} className="text-[#7f8898]" />
        <span>{title}</span>
      </div>
      <div className="flex items-center gap-2">
        {rightSlot}
        {typeof onToggle === "function" && (
          <button
            type="button"
            onClick={onToggle}
            className="rounded-md border border-[#dbe1eb] bg-white px-2 py-1 text-[11px] font-semibold text-[#566072] hover:bg-[#f6f8fc]"
          >
            {expanded ? "Collapse" : "Expand"}
          </button>
        )}
      </div>
    </div>
  );
}

function ModelSelector({ selectedModel, onSelectModel, isOpen, setIsOpen }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!isOpen) return undefined;
    const onPointerDown = (event) => {
      if (ref.current && !ref.current.contains(event.target)) setIsOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [isOpen, setIsOpen]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className="flex items-center gap-1.5 rounded-md border border-[#dbe0e8] bg-white px-3 py-1.5 text-xs font-semibold text-[#4b5260] hover:bg-[#f7f9fc] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3a78ff]"
      >
        <Sparkles size={14} className="text-[#6f7784]" />
        <span>{selectedModel.name}</span>
        <ChevronDown size={14} className={isOpen ? "rotate-180" : ""} />
      </button>
      {isOpen && (
        <div className="absolute bottom-full left-0 z-50 mb-2 w-72 overflow-hidden rounded-lg border border-[#dfe4ec] bg-white shadow-[0_14px_40px_rgba(18,24,40,0.12)]">
          <div className="p-2">
            <p className="mb-1 px-2 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7a8190]">Select model</p>
            <div role="listbox" aria-label="Available generation models" className="space-y-1">
              {AVAILABLE_MODELS.map((model) => {
                const selected = model.id === selectedModel.id;
                return (
                  <button
                    key={model.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onSelectModel(model);
                      setIsOpen(false);
                    }}
                    className={`flex w-full items-start rounded-md px-3 py-2 text-left ${selected ? "bg-[#edf3ff] text-[#1f3f86]" : "text-[#4e5664] hover:bg-[#f5f7fa]"}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2 text-xs font-semibold">
                        {model.name}{selected && <Check size={14} />}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-[#7c8492]">{model.description}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ResultBadge({ evaluation }) {
  const status = evaluation?.status || "inconclusive";
  const isHallucination = evaluation?.is_hallucination;
  let label = "Inconclusive";
  let classes = "border-[#d4daea] bg-[#f5f7fb] text-[#55617a]";
  if (status === "failed") {
    label = "Evaluation failed";
    classes = "border-[#f3c3cc] bg-[#fff4f7] text-[#b14562]";
  } else if (status === "completed" && isHallucination === true) {
    label = "Hallucination detected";
    classes = "border-[#f5a8b9] bg-[#fff2f5] text-[#b13c5f]";
  } else if (status === "completed" && isHallucination === false) {
    label = "No hallucination detected";
    classes = "border-[#b7e3c6] bg-[#eefcf3] text-[#2b824d]";
  }
  return <span className={`inline-flex rounded-md border px-2 py-1 text-xs font-semibold ${classes}`}>{label}</span>;
}

function MarkdownContent({ content }) {
  if (!content) return <p className="text-sm text-[#7a7f88]">Your generated answer will appear here.</p>;
  return (
    <div className="trace-markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{ table: ({ children }) => <div className="table-wrap"><table>{children}</table></div> }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

function ExecutionList({ items, loading, selectedId, onSelect }) {
  return (
    <section className="rounded-lg border border-[#e3e8f0] bg-[#fcfdff]">
      <SectionHeader icon={History} title="Execution history" />
      <div className="max-h-[620px] space-y-2 overflow-y-auto p-3">
        {loading ? <p className="px-1 py-2 text-sm text-[#788194]">Loading history…</p> : null}
        {!loading && items.length === 0 ? <p className="px-1 py-2 text-sm text-[#788194]">No matching executions yet. Run an evaluation to create one.</p> : null}
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            className={`w-full rounded-md border px-3 py-2.5 text-left transition-colors ${selectedId === item.id ? "border-[#8faef7] bg-[#edf3ff]" : "border-[#e4e9f2] bg-white hover:bg-[#f7f9fc]"}`}
          >
            <span className="mb-1 block truncate text-xs font-semibold text-[#344054]">{item.question}</span>
            <span className="mb-2 block text-[10px] text-[#7b8494]">{formatDateTime(item.created_at)}</span>
            <span className="flex flex-wrap items-center gap-2">
              <span className="max-w-full truncate text-[10px] text-[#6f7888]">{item.generation_model || "Unknown model"}</span>
              <ResultBadge evaluation={item.evaluation} />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

export default function AIChat() {
  const [question, setQuestion] = useState("");
  const [selectedModel, setSelectedModel] = useState(AVAILABLE_MODELS[0]);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [notice, setNotice] = useState("");
  const [attachedFile, setAttachedFile] = useState(null);
  const [currentExecution, setCurrentExecution] = useState(null);
  const [historyItems, setHistoryItems] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historySearch, setHistorySearch] = useState("");
  const [historyFilter, setHistoryFilter] = useState("all");
  const [activeView, setActiveView] = useState("workspace");
  const [inputExpanded, setInputExpanded] = useState(true);
  const [outputExpanded, setOutputExpanded] = useState(true);
  const [evaluationExpanded, setEvaluationExpanded] = useState(true);
  const fileInputRef = useRef(null);

  const refreshHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const params = new URLSearchParams({ limit: "100", offset: "0", search: historySearch.trim(), hallucination: historyFilter });
      const rows = await apiFetch(`/api/v1/executions?${params.toString()}`);
      if (!Array.isArray(rows)) throw { detail: "The executions endpoint returned an unexpected response." };
      setHistoryItems(rows.map(normalizeExecution));
    } catch (error) {
      setRequestError(errorMessage(error, "Could not load execution history."));
    } finally {
      setHistoryLoading(false);
    }
  }, [historySearch, historyFilter]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ limit: "100", offset: "0", search: "", hallucination: "all" });
    apiFetch(`/api/v1/executions?${params.toString()}`)
      .then((rows) => {
        if (!active) return;
        if (!Array.isArray(rows)) throw { detail: "The executions endpoint returned an unexpected response." };
        setHistoryItems(rows.map(normalizeExecution));
      })
      .catch((error) => {
        if (active) setRequestError(errorMessage(error, "Could not load execution history."));
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleRunEvaluation(event) {
    event.preventDefault();
    setRequestError("");
    setNotice("");
    const baseQuestion = question.trim();
    if (!baseQuestion) {
      setRequestError("Enter a question before running the evaluation.");
      return;
    }
    const fullQuestion = attachedFile
      ? `${baseQuestion}\n\nAttached document (${attachedFile.name}):\n${attachedFile.text}`
      : baseQuestion;
    if (fullQuestion.length > 30000) {
      setRequestError("The question plus attached document is too long. Shorten it or attach a smaller text file.");
      return;
    }

    setLoading(true);
    try {
      const record = await apiFetch("/api/v1/executions/run", {
        method: "POST",
        body: JSON.stringify({ question: fullQuestion, model: selectedModel.id }),
      });
      const normalized = normalizeExecution(record);
      setCurrentExecution(normalized);
      setActiveView("workspace");
      setNotice("Evaluation completed and saved to execution history.");
      await refreshHistory();
    } catch (error) {
      setRequestError(errorMessage(error, "The evaluation failed. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  async function handleSelectExecution(id) {
    setRequestError("");
    setNotice("");
    try {
      const record = normalizeExecution(await apiFetch(`/api/v1/executions/${encodeURIComponent(id)}`));
      setCurrentExecution(record);
      setQuestion(record.question || "");
      setAttachedFile(null);
      const model = AVAILABLE_MODELS.find((item) => item.id === record.generation_model);
      if (model) setSelectedModel(model);
      setActiveView("workspace");
    } catch (error) {
      setRequestError(errorMessage(error, "Could not open this execution."));
    }
  }

  async function handleAttachmentChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setRequestError("");
    const allowedExtension = /\.(txt|md|csv|json|py|js|jsx|ts|tsx|html|css|xml|yaml|yml|log)$/i.test(file.name);
    if (!allowedExtension) {
      setRequestError("Attach a text-based file (.txt, .md, .csv, .json, source code, YAML, or XML). PDF and binary files are not supported yet.");
      return;
    }
    if (file.size > 1024 * 1024) {
      setRequestError("The attached file must be 1 MB or smaller.");
      return;
    }
    try {
      const text = await file.text();
      if (!text.trim()) {
        setRequestError("The attached file is empty.");
        return;
      }
      if (text.length > MAX_ATTACHMENT_CHARS) {
        setRequestError(`The attached text must be ${MAX_ATTACHMENT_CHARS.toLocaleString()} characters or fewer.`);
        return;
      }
      setAttachedFile({ name: file.name, text });
      setNotice(`Attached ${file.name}. Its text will be included with your question when you run the evaluation.`);
    } catch {
      setRequestError("The file could not be read as text.");
    }
  }

  async function handleCopy(value, label) {
    if (!value) {
      setRequestError("Nothing to copy yet.");
      return;
    }
    const copied = await copyToClipboard(value);
    if (copied) setNotice(`${label} copied to clipboard.`);
    else setRequestError("Clipboard access was blocked by the browser. Try using a secure localhost tab.");
  }

  async function handleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setRequestError("Fullscreen is not available in this browser context.");
    }
  }

  function handleNewRun() {
    setQuestion("");
    setAttachedFile(null);
    setCurrentExecution(null);
    setRequestError("");
    setNotice("");
    setActiveView("workspace");
  }

  const evaluation = currentExecution?.evaluation;
  const metrics = currentExecution?.metrics;
  const executionStatus = loading ? "running" : currentExecution ? evaluation?.status || "completed" : "idle";

  return (
    <div className="min-h-screen bg-[#f4f6fa] px-2 py-3 text-[#2f3640] antialiased sm:px-4 sm:py-4">
      <div className="mx-auto w-full max-w-[1440px] overflow-hidden rounded-xl border border-[#dfe3ea] bg-white shadow-[0_18px_60px_rgba(16,24,40,0.08)]">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e9edf3] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md border border-[#d7dde8] bg-[#f7f9fc]"><Bot size={15} className="text-[#5d6572]" /></div>
            <div className="leading-tight">
              <p className="text-sm font-semibold text-[#252c36]">LLM Hallucination Workspace</p>
              <p className="text-[11px] text-[#7f8694]">Execution: {currentExecution?.id || "not started"}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={!currentExecution?.id} onClick={() => handleCopy(currentExecution?.id, "Execution ID")} className="rounded-md border border-[#dbe1eb] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#566072] hover:bg-[#f6f8fc] disabled:cursor-not-allowed disabled:opacity-45"><Copy size={12} className="mr-1 inline" />Copy ID</button>
            <button type="button" onClick={handleFullscreen} className="inline-flex items-center gap-1 rounded-md border border-[#dbe1eb] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#566072] hover:bg-[#f6f8fc]"><Expand size={12} />Full Screen</button>
            <button type="button" onClick={handleNewRun} className="rounded-md bg-[#2e6ef7] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#215ddd]">New Run</button>
          </div>
        </header>

        <div className="flex flex-wrap items-center gap-2 border-b border-[#e9edf3] px-4 py-2.5 sm:px-5">
          <TelemetryPill icon={Timer} label="Duration" value={formatDuration(metrics?.duration_ms)} />
          <TelemetryPill icon={Cpu} label="Generation Model" value={currentExecution?.generation_model || selectedModel.id} />
          <TelemetryPill icon={Sparkles} label="Generation Tokens" value={String(metrics?.total_tokens ?? "Unavailable")} />
          <TelemetryPill icon={Clock3} label="Timestamp" value={formatDateTime(currentExecution?.created_at)} />
          <TelemetryPill icon={FileText} label="Status" value={executionStatus} />
          <TelemetryPill icon={Timer} label="Estimated Cost" value={formatCost(metrics?.estimated_cost_usd)} />
        </div>

        <nav className="flex gap-2 border-b border-[#e9edf3] px-4 py-2 sm:px-5" aria-label="Workspace navigation">
          <button type="button" onClick={() => setActiveView("workspace")} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${activeView === "workspace" ? "bg-[#eaf1ff] text-[#2f66dc]" : "bg-[#f5f7fb] text-[#607086]"}`}>Workspace</button>
          <button type="button" onClick={() => setActiveView("history")} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${activeView === "history" ? "bg-[#eaf1ff] text-[#2f66dc]" : "bg-[#f5f7fb] text-[#607086]"}`}>Execution History</button>
        </nav>

        {requestError && <div role="alert" className="border-b border-[#f4c7cf] bg-[#fff5f7] px-4 py-2.5 text-xs text-[#ab3c5d] sm:px-5">{requestError}</div>}
        {notice && <div role="status" className="border-b border-[#cfe1ff] bg-[#eff5ff] px-4 py-2.5 text-xs text-[#2f66dc] sm:px-5">{notice}</div>}

        {activeView === "workspace" ? (
          <main className="grid gap-4 px-4 py-4 sm:px-5 sm:py-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(300px,1fr)]">
            <div className="space-y-4">
              <section className="rounded-lg border border-[#e3e8f0] bg-[#fcfdff]">
                <SectionHeader icon={FileText} title="Input" expanded={inputExpanded} onToggle={() => setInputExpanded((value) => !value)} rightSlot={<button type="button" disabled={!currentExecution?.question && !question} onClick={() => handleCopy(currentExecution?.question || question, "Input")} className="inline-flex items-center gap-1 rounded-md border border-[#dbe1eb] bg-white px-2 py-1 text-[11px] font-semibold text-[#566072] hover:bg-[#f6f8fc] disabled:cursor-not-allowed disabled:opacity-45"><Copy size={12} />Copy Input</button>} />
                {inputExpanded && (
                  <form onSubmit={handleRunEvaluation} className="space-y-3 px-4 py-3">
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#6f7784]">Question</span>
                      <textarea value={question} onChange={(event) => setQuestion(event.target.value)} rows={5} maxLength={30000} required placeholder="Ask a question and let the system assess the generated answer for potential hallucinations…" className="w-full resize-y rounded-md border border-[#dce2eb] bg-white px-3 py-2.5 text-sm text-[#2f3640] outline-none focus:border-[#7ea0f5]" />
                    </label>
                    <p className="text-[11px] leading-relaxed text-[#7b8494]">This run uses an AI evaluator without a separate reference-context field. Results are estimates, not proof of factual correctness.</p>
                    {attachedFile && <div className="flex w-fit max-w-full items-center gap-2 rounded-md border border-[#d5dced] bg-[#f7f9fc] px-2.5 py-1.5 text-xs text-[#576173]"><Paperclip size={12} /><span className="max-w-[220px] truncate">{attachedFile.name}</span><span className="text-[#8a92a1]">included</span><button type="button" onClick={() => setAttachedFile(null)} className="text-[#8790a2] hover:text-[#2f3640]" aria-label="Remove attachment"><X size={14} /></button></div>}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <ModelSelector selectedModel={selectedModel} onSelectModel={setSelectedModel} isOpen={modelMenuOpen} setIsOpen={setModelMenuOpen} />
                        <button type="button" onClick={() => fileInputRef.current?.click()} className="rounded-md border border-[#dbe1eb] bg-white p-2 text-[#768091] hover:bg-[#f7f9fc]" title="Attach text file" aria-label="Attach text file"><Paperclip size={15} /></button>
                        <input ref={fileInputRef} type="file" accept=".txt,.md,.csv,.json,.py,.js,.jsx,.ts,.tsx,.html,.css,.xml,.yaml,.yml,.log" onChange={handleAttachmentChange} className="hidden" />
                      </div>
                      <button type="submit" disabled={loading || !question.trim()} className="inline-flex items-center gap-1.5 rounded-md bg-[#2e6ef7] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#215ddd] disabled:cursor-not-allowed disabled:bg-[#9db9f8]"><ArrowUp size={14} className={loading ? "animate-pulse" : ""} />{loading ? "Running Evaluation…" : "Run Evaluation"}</button>
                    </div>
                  </form>
                )}
              </section>

              <section className="rounded-lg border border-[#e3e8f0] bg-[#fcfdff]">
                <SectionHeader icon={Bot} title="Output" expanded={outputExpanded} onToggle={() => setOutputExpanded((value) => !value)} rightSlot={<button type="button" onClick={() => handleCopy(currentExecution?.answer || "", "Output")} disabled={!currentExecution?.answer} className="inline-flex items-center gap-1 rounded-md border border-[#dbe1eb] bg-white px-2 py-1 text-[11px] font-semibold text-[#566072] hover:bg-[#f6f8fc] disabled:cursor-not-allowed disabled:opacity-45"><Copy size={12} />Copy Output</button>} />
                {outputExpanded && <div className="min-h-[170px] px-4 py-3"><MarkdownContent content={currentExecution?.answer} />{currentExecution?.answer && <p className="mt-4 border-t border-[#eef1f6] pt-2 text-[10px] text-[#8790a0]">Generated by {currentExecution.generation_model || "the selected model"} · {formatDateTime(currentExecution.created_at)}</p>}</div>}
              </section>

              <section className="rounded-lg border border-[#e3e8f0] bg-[#fcfdff]">
                <SectionHeader icon={Sparkles} title="Evaluation" expanded={evaluationExpanded} onToggle={() => setEvaluationExpanded((value) => !value)} />
                {evaluationExpanded && <div className="space-y-3 px-4 py-4">
                  {!currentExecution ? <p className="text-sm text-[#7a7f88]">Run a question to see its evaluation here.</p> : <>
                    <div className="flex flex-wrap items-center justify-between gap-2"><ResultBadge evaluation={evaluation} /><span className="text-[11px] text-[#7b8494]">{evaluation?.confidence == null ? "Confidence unavailable" : `Confidence ${(Number(evaluation.confidence) * 100).toFixed(0)}%`}</span></div>
                    <div className="rounded-md border border-[#e3e8f0] bg-white p-3">
                      <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[#7f8795]">Explanation</p>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#3e4654]">{evaluation?.explanation || "No explanation was returned."}</p>
                    </div>
                  </>}
                </div>}
              </section>
            </div>

            <aside className="space-y-3">
              <section className="rounded-lg border border-[#e3e8f0] bg-[#fcfdff]">
                <SectionHeader icon={Search} title="Find executions" />
                <div className="space-y-2 px-3 py-3">
                  <label className="relative block"><Search size={13} className="absolute left-2 top-2.5 text-[#7b8494]" /><input value={historySearch} onChange={(event) => setHistorySearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") refreshHistory(); }} placeholder="Search questions or answers" className="w-full rounded-md border border-[#dce2eb] bg-white py-2 pl-7 pr-2 text-xs text-[#2f3640] outline-none focus:border-[#7ea0f5]" /></label>
                  <select aria-label="Filter by evaluation result" value={historyFilter} onChange={(event) => setHistoryFilter(event.target.value)} className="w-full rounded-md border border-[#dce2eb] bg-white px-2 py-2 text-xs text-[#2f3640] outline-none focus:border-[#7ea0f5]">
                    <option value="all">All results</option><option value="true">Hallucination detected</option><option value="false">No hallucination detected</option><option value="inconclusive">Inconclusive</option><option value="failed">Evaluation failed</option>
                  </select>
                  <button type="button" onClick={refreshHistory} disabled={historyLoading} className="w-full rounded-md border border-[#dbe1eb] bg-white px-2 py-2 text-xs font-semibold text-[#566072] hover:bg-[#f6f8fc] disabled:opacity-50">{historyLoading ? "Refreshing…" : "Apply filters"}</button>
                </div>
              </section>
              <ExecutionList items={historyItems} loading={historyLoading} selectedId={currentExecution?.id} onSelect={handleSelectExecution} />
            </aside>
          </main>
        ) : (
          <main className="space-y-3 px-4 py-4 sm:px-5 sm:py-5">
            <section className="rounded-lg border border-[#e3e8f0] bg-[#fcfdff]">
              <SectionHeader icon={History} title="Execution history" rightSlot={<button type="button" onClick={refreshHistory} disabled={historyLoading} className="rounded-md border border-[#dbe1eb] bg-white px-2 py-1 text-[11px] font-semibold text-[#566072] hover:bg-[#f6f8fc] disabled:opacity-50">Refresh</button>} />
              <div className="grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-3">
                {historyLoading && historyItems.length === 0 && <p className="text-sm text-[#788194]">Loading execution history…</p>}
                {!historyLoading && historyItems.length === 0 && <p className="text-sm text-[#788194]">No saved executions found.</p>}
                {historyItems.map((item) => <button key={item.id} type="button" onClick={() => handleSelectExecution(item.id)} className={`rounded-md border p-3 text-left ${currentExecution?.id === item.id ? "border-[#8faef7] bg-[#edf3ff]" : "border-[#e4e9f2] bg-white hover:bg-[#f7f9fc]"}`}><span className="mb-1 block line-clamp-2 text-xs font-semibold text-[#344054]">{item.question}</span><span className="mb-2 block text-[10px] text-[#7b8494]">{formatDateTime(item.created_at)}</span><span className="mb-2 block truncate text-[10px] text-[#6f7888]">{item.generation_model}</span><ResultBadge evaluation={item.evaluation} /></button>)}
              </div>
            </section>
          </main>
        )}
      </div>
    </div>
  );
}
