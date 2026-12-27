"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import Markdown from "react-markdown";
import { ArrowRight, BookOpen, CheckCircle2, Download, FileText, LogOut, Search, Sparkles, Trash2, UploadCloud } from "lucide-react";
import { json, request, runAgent, useResource, type AgentResult, type Citation } from "@/lib/api";
import { download } from "@/lib/utils";
import { browserAuth } from "@/lib/supabase";
import { DataTable, Empty, ErrorBox, errorText, Loading, Panel, type Item } from "./shared";
import { Button } from "./ui/button";
import type { WorkspaceProps as DashboardFilters } from "./workspace";
type WorkspaceProps = DashboardFilters & { demo: boolean; path: string | null; base: string; notify: (message: string) => void };


function Sources({ citations }: { citations: Citation[] }) {
  if (!citations.length) return null;
  return <section className="sources" aria-label="Document citations"><h3><BookOpen size={15} /> Sources</h3>
    {citations.map((citation, index) => <details key={index}><summary>{citation.name} · {citation.page ? "page " + citation.page : "section " + citation.position}</summary><p>{citation.content}</p></details>)}
  </section>;
}
function sourcesText(citations: Citation[]) {
  return citations.length ? "\n\n## Document sources\n\n" + citations.map(source => "- " + source.name + " · " + (source.page ? "page " + source.page : "section " + source.position) + "\n\n" + source.content.replaceAll("\n", " ")).join("\n\n") : "";
}
function MarkdownContent({ text }: { text: string }) { return <div className="markdown"><Markdown>{text}</Markdown></div>; }

type DocumentItem = Item & { chunk_count: number };
export function KnowledgePage(props: WorkspaceProps) {
  const root = props.demo ? "/demo" : "";
  const documents = useResource<DocumentItem[]>(root + "/documents");
  const [file, setFile] = useState<File>();
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<Citation[]>();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState("");
  async function perform(key: string, action: () => Promise<void>) {
    setBusy(key); setError("");
    try { await action(); } catch (err) { setError(errorText(err)); } finally { setBusy(""); }
  }
  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    const inputForm = event.currentTarget;
    void perform("upload", async () => {
      const form = new FormData(); form.append("file", file);
      await request("/documents", { method: "POST", body: form });
      documents.refresh(); props.notify("Document indexed."); setFile(undefined); inputForm.reset();
    });
  }
  return <div className="page-stack"><ErrorBox message={error} />
    <div className="two-grid">
      <Panel title="Business documents" subtitle={props.demo ? "Bundled synthetic operating guidance" : "Indexed excerpts support cited answers"}>
        {documents.loading && <Loading />}<ErrorBox message={documents.error} retry={documents.refresh} />
        {documents.data?.map(document => <div className="item-row" key={document.id}><span className="kpi-icon blue"><FileText size={17} /></span><div><strong>{document.name}</strong><small>{document.chunk_count} indexed {document.chunk_count === 1 ? "section" : "sections"}</small></div>
          {!props.demo && (confirm === document.id ? <><Button variant="danger" size="small" disabled={!!busy} onClick={() => perform("delete", async () => { await json("/documents/" + document.id, undefined, "DELETE"); documents.refresh(); setConfirm(""); setResults(undefined); props.notify("Document and its embeddings deleted."); })}>Delete</Button><Button variant="ghost" size="small" onClick={() => setConfirm("")}>Cancel</Button></> :
            <Button variant="ghost" size="icon" aria-label={"Delete " + document.name} onClick={() => setConfirm(document.id)}><Trash2 size={16} /></Button>)}
        </div>)}
        {documents.data?.length === 0 && <div className="table-empty">No indexed documents yet.</div>}
      </Panel>
      {props.demo ? <Panel title="Search sample guidance" subtitle="Try inventory, returns, forecasting or profitability">
        <form className="search-form" onSubmit={event => { event.preventDefault(); void perform("search", async () => setResults(await json<Citation[]>(root + "/search", { query: term.trim() }))); }}>
          <input value={term} onChange={event => setTerm(event.target.value)} placeholder="Search guidance" aria-label="Search guidance" maxLength={1000} /><Button type="submit" disabled={!!busy || term.trim().length < 2}><Search size={16} /> Search</Button></form>
      </Panel> :
        <Panel title="Upload a document" subtitle="PDF, TXT or DOCX · up to 4 MB"><form className="form-stack" onSubmit={upload}><label className="upload-area"><UploadCloud size={26} /><strong>{file?.name ?? "Choose a document"}</strong><input type="file" aria-label="Choose a document" accept=".pdf,.txt,.docx" onChange={event => setFile(event.target.files?.[0])} /></label>
          <div className="form-actions"><Button type="submit" disabled={!file || !!busy}>{busy === "upload" ? "Indexing…" : "Upload and index"}</Button></div></form></Panel>}
    </div>
    {!props.demo && <Panel title="Search documents"><form className="search-form" onSubmit={event => { event.preventDefault(); void perform("search", async () => setResults(await json<Citation[]>("/search", { query: term.trim() }))); }}>
      <input value={term} onChange={event => setTerm(event.target.value)} aria-label="Search guidance" placeholder="Search indexed guidance" maxLength={1000} /><Button type="submit" disabled={!!busy || term.trim().length < 2}><Search size={16} /> Search</Button></form></Panel>}
    {busy === "search" && <Loading />}
    {results && (results.length ? <Panel title="Retrieved excerpts"><Sources citations={results} /></Panel> : <Empty title="No relevant excerpts" text="Try a different query or add related documents." />)}
  </div>;
}

export function DecisionPage(props: WorkspaceProps) {
  const [result, setResult] = useState<AgentResult>();
  const [status, setStatus] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const reports = useResource<Item[]>(props.demo ? null : "/reports");
  async function generate() {
    if (!props.path) return;
    setBusy(true); setSaved(false); setStatus([]); setResult(undefined); setError("");
    try {
      setResult(await runAgent(props.path + "/agent", { report: true, question: "Generate a business decision report",
        ...Object.fromEntries(Object.entries(props.filters).filter(([, value]) => value)) }, step => setStatus(previous => [...previous, step])));
      props.notify("Decision report generated.");
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }
  async function save() {
    if (!result) return;
    setBusy(true); setError("");
    try {
      await json("/reports", { name: "Decision report · " + new Date().toLocaleDateString(), markdown: result.markdown + sourcesText(result.citations) });
      reports.refresh(); setSaved(true); props.notify("Report saved.");
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }
  return <div className="page-stack">
    <ErrorBox message={error || reports.error} />
    <Panel title="Generate a business decision report" subtitle="The agent checks KPIs, forecasts, anomalies and relevant guidance before proposing actions."
      action={<Button disabled={busy || !props.path} onClick={generate}><Sparkles size={16} />{busy ? "Working…" : "Generate report"}</Button>}>
      {status.length ? <ol className="execution" aria-live="polite">{status.map((step, index) => <li key={index}><CheckCircle2 size={16} />{step}</li>)}{busy && <li><span className="spinner" />Executing workflow</li>}</ol> :
        <div className="info-strip">{props.demo ? "Scope: synthetic retail transactions" : "Scope: active dataset"}{Object.values(props.filters).some(Boolean) ? " · current filters applied" : " · all dates and products"}</div>}
    </Panel>
    {result && <Panel title="Decision report" action={<div className="inline-actions">
      {!props.demo && <Button variant="outline" disabled={busy || saved} onClick={save}>{saved ? "Saved" : "Save report"}</Button>}
      <Button variant="outline" onClick={() => download(new Blob([result.markdown + sourcesText(result.citations)], { type: "text/markdown" }), "decisioniq-report.md")}><Download size={15} /> Download</Button></div>}>
      <MarkdownContent text={result.markdown} /><Sources citations={result.citations} />
    </Panel>}
    {!props.demo && <Panel title="Saved reports">{reports.loading ? <Loading /> : reports.data?.length ? <div className="saved-list">{reports.data.map(item => <div key={item.id} className="item-row"><span className="kpi-icon blue"><FileText size={17} /></span><div><strong>{item.name}</strong><small>{item.created_at ? new Date(item.created_at).toLocaleDateString() : ""}</small></div><Button variant="outline" size="small" disabled={busy} onClick={async () => { setError(""); setBusy(true); try { const report = await json<{ markdown: string }>("/reports/" + item.id); setResult({ markdown: report.markdown, citations: [], generated: false }); setSaved(true); } catch (err) { setError(errorText(err)); } finally { setBusy(false); } }}>Open</Button></div>)}</div> : <div className="table-empty">No reports saved.</div>}</Panel>}
  </div>;
}

export function SettingsPage(props: WorkspaceProps & { email: string; dark: boolean; setTheme: (value: boolean) => void; logout: () => Promise<void> }) {
  const conversations = useResource<Item[]>(props.demo ? null : "/conversations");
  const reports = useResource<Item[]>(props.demo ? null : "/reports");
  const [notice, setNotice] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [displayName, setDisplayName] = useState("");
  async function remove(kind: "conversations" | "reports", id: string) {
    setBusy(true); setNotice("");
    try {
      await json("/" + kind + "/" + id, undefined, "DELETE");
      (kind === "reports" ? reports : conversations).refresh(); setConfirm(""); props.notify("Item deleted.");
    } catch (err) { setNotice(errorText(err)); } finally { setBusy(false); }
  }
  return <div className="page-stack"><ErrorBox message={notice || conversations.error || reports.error} />
    <div className="two-grid">
      <Panel title="Profile"><DataTable rows={[{ account: props.demo ? "Demo visitor" : props.email, mode: props.demo ? "Synthetic demo" : "Private workspace" }]} label="profile" />
        {!props.demo && <form className="search-form" onSubmit={async event => {
          event.preventDefault(); setBusy(true); setNotice("");
          try { const { error } = await browserAuth().auth.updateUser({ data: { display_name: displayName.trim() } }); if (error) throw error; props.notify("Profile updated."); }
          catch (err) { setNotice(errorText(err)); } finally { setBusy(false); }
        }}><input value={displayName} onChange={event => setDisplayName(event.target.value)} aria-label="Display name" placeholder="Display name" maxLength={80} required /><Button type="submit" disabled={busy}>Save</Button></form>}
        {!props.demo && <Button variant="outline" onClick={props.logout}><LogOut size={16} /> Log out</Button>}
      </Panel>
      <Panel title="Appearance" subtitle="Choose a theme for this browser"><div className="theme-choice"><Button variant={props.dark ? "outline" : "primary"} aria-pressed={!props.dark} onClick={() => props.setTheme(false)}>Light</Button><Button variant={props.dark ? "primary" : "outline"} aria-pressed={props.dark} onClick={() => props.setTheme(true)}>Dark</Button></div></Panel>
    </div>
    <Panel title="Workspace resources"><div className="resource-links"><Link href={props.base + "/data"}>Manage datasets <ArrowRight size={15} /></Link><Link href={props.base + "/knowledge"}>Manage knowledge base <ArrowRight size={15} /></Link></div></Panel>
    {props.demo ? <Panel title="Demo conversation"><Button variant="outline" onClick={() => { sessionStorage.removeItem("diq-demo-thread"); props.notify("Demo history cleared."); }}>Clear demo history</Button></Panel> :
      ([["conversations", conversations.data], ["reports", reports.data]] as const).map(([kind, list]) => <Panel title={kind === "reports" ? "Saved reports" : "Saved conversations"} key={kind}>
        {list?.length ? list.map(item => <div className="item-row" key={item.id}><div><strong>{item.name}</strong></div>{confirm === item.id ? <><Button variant="danger" size="small" disabled={busy} onClick={() => remove(kind, item.id)}>Delete</Button><Button variant="ghost" size="small" onClick={() => setConfirm("")}>Cancel</Button></> : <Button variant="ghost" size="icon" aria-label={"Delete " + item.name} onClick={() => setConfirm(item.id)}><Trash2 size={16} /></Button>}</div>) : <div className="table-empty">No saved items.</div>}
      </Panel>)}
  </div>;
}
