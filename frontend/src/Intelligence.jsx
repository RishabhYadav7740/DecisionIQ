import { useState } from "react";
import { Download, FileText, Plus, Search, Send, Trash2 } from "lucide-react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { api, download, label, number, useApi } from "./api";
import { Card, Empty, ErrorBox, Loading, Sources, Table } from "./ui";

const starters = ["Which product has the highest profit?", "How did sales change last month?",
  "Which categories generate the most revenue?", "What could sales be next month?"];
const MarkdownBody = ({ children }) => <div className="markdown"><Markdown skipHtml components={{ img: () => null }} remarkPlugins={[remarkGfm]}>{children}</Markdown></div>;
const context = (documents, includeSamples) => ({ documents, include_samples: includeSamples });

export function Assistant({ selection, documents, includeSamples }) {
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState("");
  const [sendUploads, setSendUploads] = useState(false);
  const [shareEvidence, setShareEvidence] = useState(false);
  const [evidence, setEvidence] = useState(null);
  const [checking, setChecking] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (!question.trim() || working || (selection.rows && !shareEvidence)) return;
    const text = question.trim();
    setWorking(true); setError("");
    try {
      const result = await api("chat", { ...selection, ...context(sendUploads ? documents : [], includeSamples),
        include_documents_in_prompt: sendUploads, question: text,
        history: messages.slice(-8).map(({ role, content }) => ({ role, content: content.slice(0, 4500) })) });
      setMessages(old => [...old, { role: "user", content: text }, { role: "assistant", content: result.markdown, sources: result.sources }]);
      setQuestion("");
    } catch (problem) { setError(problem.message); }
    finally { setWorking(false); }
  }
  async function showEvidence() {
    if (!question.trim()) return;
    setChecking(true); setError(""); setEvidence(null);
    try {
      setEvidence(await api("evidence", { ...selection, ...context(documents, includeSamples), question: question.trim() }));
    } catch (problem) { setError(problem.message); }
    finally { setChecking(false); }
  }

  return <Card title="Business conversation" action={messages.length > 0 && <button className="button" disabled={working} onClick={() => { setMessages([]); setQuestion(""); setError(""); }}>New conversation</button>}>
    <p className="caption">Gemini receives your question and related calculations. Use questions and data that can be shared with Google.</p>
    <div className="conversation">
      {!messages.length && <div className="prompt-list">{starters.map(prompt => <button key={prompt} className="button" onClick={() => setQuestion(prompt)}>{prompt}</button>)}</div>}
      {messages.map((message, i) => <div key={i} className={"message " + message.role}>
        <strong>{message.role === "user" ? "You" : "DecisionIQ · Gemini"}</strong>
        {message.role === "user" ? <p>{message.content}</p> : <MarkdownBody>{message.content}</MarkdownBody>}
        <Sources sources={message.sources} />
      </div>)}
      {working && <p className="caption" role="status">Calculating evidence and waiting for Gemini…</p>}
    </div>
    <ErrorBox error={error} />
    <form onSubmit={submit} className="stack">
      {selection.rows && <label className="check"><input type="checkbox" checked={shareEvidence} onChange={e => setShareEvidence(e.target.checked)} /> Share calculated evidence from my dataset with Gemini</label>}
      {documents.length > 0 && <label className="check"><input type="checkbox" checked={sendUploads} onChange={e => setSendUploads(e.target.checked)} /> Share relevant passages from my uploaded documents with Gemini</label>}
      <label className="field">Ask about sales, profit or business documents<textarea rows="3" value={question} maxLength={1600} onChange={e => setQuestion(e.target.value)} placeholder="How did revenue change?" /></label>
      <button className="button primary self-start" disabled={working || question.trim().length < 2 || (!!selection.rows && !shareEvidence)}><Send size={16} /> Send question</button>
      <button type="button" className="button self-start" disabled={checking || question.trim().length < 2} onClick={showEvidence}>{checking ? "Calculating…" : "Show calculated evidence"}</button>
    </form>
    {evidence && <section className="calculated-evidence stack" aria-label="Calculated evidence">
      <h3>Calculated evidence</h3>
      <Table name="metrics" rows={Object.entries(evidence.evidence.totals).map(([key, value]) => ({ metric: label(key), value }))} />
      {evidence.evidence.months?.length > 0 && <Table name="recent months" rows={evidence.evidence.months} />}
      {evidence.evidence.products_by_profit?.length > 0 && <Table name="products by profit" columns={["product", "profit", "revenue"]} rows={evidence.evidence.products_by_profit} />}
      {evidence.evidence.categories?.length > 0 && <Table name="category revenue" columns={["category", "revenue"]} rows={evidence.evidence.categories} />}
      {evidence.evidence.forecast?.future && <Table name="estimated sales" rows={evidence.evidence.forecast.future} />}
      {evidence.evidence.forecast?.message && <p className="caption">{evidence.evidence.forecast.message}</p>}
      <Sources sources={evidence.sources} />
    </section>}
  </Card>;
}

export function Knowledge({ documents, setDocuments, includeSamples, setIncludeSamples }) {
  const bundled = useApi("knowledge/sample", undefined);
  const [file, setFile] = useState(null);
  const [inputKey, resetInput] = useState(0);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  async function perform(action, work) {
    setBusy(action); setError("");
    try { await work(); } catch (problem) { setError(problem.message); }
    finally { setBusy(""); }
  }
  function upload(event) {
    event.preventDefault();
    perform("upload", async () => {
      const form = new FormData();
      form.append("file", file);
      const result = await api("knowledge/upload", form);
      setDocuments(items => [...items, { ...result, id: crypto.randomUUID() }]);
      setFile(null); setResults(null); resetInput(key => key + 1);
    });
  }
  function search(event) {
    event.preventDefault();
    perform("search", async () => {
      setResults(null);
      const result = await api("knowledge/search", { question: query.trim(), ...context(documents, includeSamples) });
      setResults(result.sources);
    });
  }
  return <div className="stack"><ErrorBox error={error} /><div className="two">
    <Card title="Documents" detail="Sample documents and uploads available in this tab">
      <label className="check"><input type="checkbox" checked={includeSamples} disabled={!!busy} onChange={e => { setIncludeSamples(e.target.checked); setResults(null); }} /> Include sample policies</label>
      <ErrorBox error={bundled.error} retry={bundled.retry} />{bundled.loading && <Loading />}
      {includeSamples && bundled.data?.map(item => <div className="file-row" key={item.name}><FileText size={17} /><div><b>{item.name}</b><small>{item.passages} passages · sample</small></div></div>)}
      {documents.map(item => <div className="file-row" key={item.id}><FileText size={17} /><div><b>{item.name}</b><small>{item.chunks.length} passages</small></div>
        <button className="icon-button" disabled={!!busy} aria-label={"Remove " + item.name} onClick={() => { setDocuments(items => items.filter(doc => doc.id !== item.id)); setResults(null); }}><Trash2 size={16} /></button>
      </div>)}
      {!includeSamples && !documents.length && <Empty>No documents are included.</Empty>}
    </Card>
    <Card title="Add a document" detail="PDF, TXT or DOCX · up to 2 MB · five uploads per session">
      <form className="stack" onSubmit={upload}><label className="upload"><Plus size={22} /><b>{file?.name ?? "Choose document"}</b><input key={inputKey} type="file" aria-label="Choose document" accept=".pdf,.txt,.docx" onChange={e => setFile(e.target.files?.[0] ?? null)} disabled={!!busy || documents.length >= 5} /></label>
        <button className="button primary self-start" disabled={!file || !!busy || documents.length >= 5}>{busy === "upload" ? "Reading…" : "Add document"}</button>
      </form>
    </Card>
  </div><Card title="Search passages" detail="Matches are ranked by text similarity. Search works without Gemini.">
    <form onSubmit={search} className="row"><input aria-label="Search documents" value={query} onChange={e => setQuery(e.target.value)} placeholder="Try inventory replenishment" maxLength={1600} />
      <button className="button primary" disabled={query.trim().length < 2 || !!busy}><Search size={16} /> Search</button>
    </form>
    {busy === "search" && <Loading />}{results?.length > 0 && <Sources sources={results} />}{results?.length === 0 && <Empty>No relevant passages found.</Empty>}
  </Card></div>;
}

export function Decisions({ selection, documents, includeSamples, data }) {
  const [task, setTask] = useState("Analyze business performance and generate a decision report");
  const [report, setReport] = useState(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [sales, setSales] = useState(5);
  const [expenses, setExpenses] = useState(0);
  const [scenario, setScenario] = useState(null);
  const [scenarioError, setScenarioError] = useState("");
  const [calculating, setCalculating] = useState(false);
  async function generate(event) {
    event.preventDefault();
    setWorking(true); setReport(null); setError("");
    try { setReport(await api("report", { ...selection, ...context(documents, includeSamples), question: task.trim() })); }
    catch (problem) { setError(problem.message); }
    finally { setWorking(false); }
  }
  async function calculate(event) {
    event.preventDefault();
    setCalculating(true); setScenario(null); setScenarioError("");
    try { setScenario(await api("scenario", { ...selection, sales_change: Number(sales), expenses_change: Number(expenses) })); }
    catch (problem) { setScenarioError(problem.message); }
    finally { setCalculating(false); }
  }
  return <div className="stack"><div className="two"><Card title="Decision report" detail="The agent chooses analysis tools based on your task.">
    <form className="stack" onSubmit={generate}><label className="field">Business task<textarea value={task} onChange={e => setTask(e.target.value)} rows="3" maxLength={1600} /></label>
      <button className="button primary self-start" disabled={working || task.trim().length < 2}><FileText size={16} />{working ? "Running analysis…" : "Generate report"}</button></form>
      <ErrorBox error={error} />
  </Card><Card title="What-if analysis" detail="Cost of goods moves with sales. Operating expenses change by the amount entered.">
    {data && !data.scenario_available && <Empty>Map complete cost and expenses columns and select a period with positive revenue.</Empty>}
    <form className="stack" onSubmit={calculate}><div className="two">
      <label className="field">Sales change (%)<input type="number" required min="-90" max="300" step="any" value={sales} onChange={e => { setSales(e.target.value); setScenario(null); }} /></label>
      <label className="field">Expense change (%)<input type="number" required min="-90" max="300" step="any" value={expenses} onChange={e => { setExpenses(e.target.value); setScenario(null); }} /></label>
      </div><button className="button primary self-start" disabled={calculating || !data?.scenario_available}>{calculating ? "Calculating…" : "Calculate scenario"}</button></form>
    <ErrorBox error={scenarioError} />
    {scenario && <dl className="scenario"><div><dt>Projected revenue</dt><dd>{number(scenario.revenue)}</dd></div><div><dt>Projected profit</dt><dd>{number(scenario.profit)}</dd></div>
      <div><dt>Projected margin</dt><dd>{number(scenario.margin)}%</dd></div><div><dt>Profit difference</dt><dd>{number(scenario.profit_change)}</dd></div></dl>}
  </Card></div>{working && <Loading />}
  {report && <Card title="Business decision report" action={<button className="button" onClick={() => download("decisioniq-report.md", report.markdown, "text/markdown")}><Download size={16} /> Download</button>}>
    <ul className="steps">{report.steps.map(step => <li key={step}>{step}</li>)}</ul>
    <MarkdownBody>{report.markdown}</MarkdownBody><Sources sources={report.sources} />
  </Card>}</div>;
}
