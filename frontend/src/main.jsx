import { StrictMode, Suspense, lazy, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { Activity, ArrowRight, BarChart3, BookOpen, BrainCircuit, ChevronRight, Database, FileText, LayoutDashboard, Menu, X } from "lucide-react";
import "@fontsource-variable/inter";
import "./styles.css";
import { useApi } from "./api";
import { Analytics, Overview } from "./Analytics";
import { DataStudio } from "./DataStudio";
import { Predictions } from "./Predictions";
import { ErrorBox, Loading } from "./ui";

const Assistant = lazy(() => import("./Intelligence").then(module => ({ default: module.Assistant })));
const Decisions = lazy(() => import("./Intelligence").then(module => ({ default: module.Decisions })));
const Knowledge = lazy(() => import("./Intelligence").then(module => ({ default: module.Knowledge })));

const items = [
  ["", "Overview", LayoutDashboard], ["data", "Data Studio", Database], ["analytics", "Analytics", BarChart3],
  ["predictions", "Predictions", Activity], ["assistant", "AI Assistant", BrainCircuit],
  ["knowledge", "Knowledge Base", BookOpen], ["decisions", "Decision Center", FileText],
];
const blank = { start: "", end: "", category: "", product: "", region: "" };
const pathFor = page => "/demo" + (page ? "/" + page : "");

function Logo({ onClick }) {
  return <a href="/" className="logo" onClick={onClick}><span className="logo-mark"><Activity size={20} strokeWidth={2.8} /></span>Decision<span>IQ</span></a>;
}

function Landing({ go }) {
  return <div className="landing"><header><Logo /><a href="/demo" className="button" onClick={e => go(e, "/demo")}>Open Dashboard <ArrowRight size={16} /></a></header>
    <main className="landing-main"><section><small>Retail intelligence</small><h1>Clearer decisions start with your sales data.</h1>
      <p>Explore revenue and profit, compare sales forecasts, and turn business evidence into a decision report.</p>
      <a className="button primary" href="/demo" onClick={e => go(e, "/demo")}>Open Dashboard <ArrowRight size={17} /></a></section>
      <aside className="landing-features">{[[BarChart3, "Understand performance", "Compare categories, products and regions."],
        [Activity, "Plan ahead", "See weekly forecasts and test your assumptions."],
        [BookOpen, "Find the evidence", "Search policies and build cited business reports."]].map(([Icon, title, caption]) => <article key={title}><Icon size={21} /><div><h2>{title}</h2><p>{caption}</p></div></article>)}</aside>
    </main></div>;
}

function FilterBar({ filters, change, reference }) {
  return <div className="filters card">
    {[["start", "Start date"], ["end", "End date"]].map(([key, title]) => <label key={key}>{title}<input type="date" value={filters[key]} min={reference?.range.start} max={reference?.range.end} onChange={e => change(key, e.target.value)} /></label>)}
    {[["category", "Category"], ["product", "Product"], ["region", "Region"]].map(([key, title]) => reference?.options[key]?.length > 0 &&
      <label key={key}>{title}<select value={filters[key]} onChange={e => change(key, e.target.value)}>
        <option value="">All {key === "category" ? "categories" : key + "s"}</option>{reference.options[key].map(option => <option key={option}>{option}</option>)}
      </select></label>)}
    {Object.values(filters).some(Boolean) && <button className="button reset" onClick={() => change()}>Reset filters</button>}
  </div>;
}

function Workspace({ page, go, dataset, lastUpload, activate, documents, setDocuments, includeSamples, setIncludeSamples, filters, setFilters }) {
  const [menu, setMenu] = useState(false);
  const selected = items.find(([route]) => route === page);
  const selection = useMemo(() => ({ rows: dataset?.rows ?? null, ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)) }), [dataset, filters]);
  const unfiltered = useMemo(() => ({ rows: dataset?.rows ?? null }), [dataset]);
  const reference = useApi("analytics", unfiltered);
  const analytics = useApi("analytics", selection);
  const data = analytics.data;
  const filterPage = ["", "analytics", "predictions", "assistant", "decisions"].includes(page);
  function navigate(event, path) { setMenu(false); go(event, path); }
  return <div className="workspace">
    <a className="skip" href="#content">Skip to content</a>
    {menu && <button className="overlay" aria-label="Close menu" onClick={() => setMenu(false)} />}
    <aside className={"sidebar" + (menu ? " open" : "")}>
      <div className="sidebar-logo"><Logo onClick={e => navigate(e, "/")} /><button className="icon-button mobile-menu" aria-label="Close navigation" onClick={() => setMenu(false)}><X size={19} /></button></div>
      <nav aria-label="Dashboard">{items.map(([route, title, Icon]) => <a key={route} href={pathFor(route)} onClick={e => navigate(e, pathFor(route))} aria-current={route === page ? "page" : undefined}>
        <Icon size={17} /><span>{title}</span>{route === page && <ChevronRight size={15} className="nav-arrow" />}
      </a>)}</nav>
      <div className="sidebar-foot"><small>Active dataset</small><strong title={dataset?.name}>{dataset?.name ?? "Synthetic retail sample"}</strong></div>
    </aside>
    <div className="workspace-body"><header className="top-bar">
      <div><button className="icon-button mobile-menu" onClick={() => setMenu(true)} aria-label="Open navigation" aria-expanded={menu}><Menu size={20} /></button>
        <span>Workspace</span><ChevronRight size={14} /><b>{selected[1]}</b></div>
      {page !== "data" && <a href="/demo/data" className="button small" onClick={e => navigate(e, "/demo/data")}><Database size={15} /> Change dataset</a>}
    </header>
    <main id="content" className="workspace-content">
      <div className="page-title"><div><h1>{selected[1]}</h1>{filterPage && <p>{dataset?.name ?? "Synthetic retail sample"}{data?.period ? " · " + data.period.start + " to " + data.period.end : ""}</p>}</div></div>
      <div className="stack">
        {filterPage && <FilterBar filters={filters} reference={reference.data} change={(key, value) => setFilters(old => key ? { ...old, [key]: value } : blank)} />}
        {filterPage && <ErrorBox error={analytics.error} retry={analytics.retry} />}
        {(page === "" || page === "analytics") && (analytics.loading ? <Loading /> : data && (page === "" ? <Overview data={data} isSample={!dataset} /> : <Analytics data={data} />))}
        {page === "data" && <DataStudio dataset={dataset} lastUpload={lastUpload} activate={activate} />}
        {page === "predictions" && <Predictions selection={selection} />}
        <Suspense fallback={<Loading />}>
        {page === "assistant" && <Assistant key={dataset?.version ?? "sample"} selection={selection} documents={documents} includeSamples={includeSamples} />}
        {page === "knowledge" && <Knowledge documents={documents} setDocuments={setDocuments} includeSamples={includeSamples} setIncludeSamples={setIncludeSamples} />}
        {page === "decisions" && <Decisions key={(dataset?.version ?? "sample") + JSON.stringify(filters)} selection={selection} documents={documents} includeSamples={includeSamples} data={data} />}
        </Suspense>
      </div>
    </main></div>
  </div>;
}

function App() {
  const [path, setPath] = useState(location.pathname);
  const [dataset, setDataset] = useState(null);
  const [lastUpload, setLastUpload] = useState(null);
  const [filters, setFilters] = useState(blank);
  const [documents, setDocuments] = useState([]);
  const [includeSamples, setIncludeSamples] = useState(true);
  useEffect(() => {
    const sync = () => { setPath(location.pathname); window.scrollTo(0, 0); };
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  function go(event, target) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (path !== target) history.pushState(null, "", target);
    setPath(target); window.scrollTo(0, 0);
  }
  function activate(value) {
    const next = value ? { ...value, version: value.version ?? crypto.randomUUID() } : null;
    setDataset(next);
    if (next) setLastUpload(next);
    setFilters(blank);
  }
  if (path === "/") return <Landing go={go} />;
  const current = items.find(([page]) => path.replace(/\/$/, "") === pathFor(page));
  if (!current) return <main className="not-found"><Logo onClick={e => go(e, "/")} /><h1>Page not found</h1><a href="/demo" onClick={e => go(e, "/demo")} className="button primary">Open Dashboard</a></main>;
  return <Workspace page={current[0]} go={go} dataset={dataset} lastUpload={lastUpload} activate={activate} documents={documents} setDocuments={setDocuments}
    includeSamples={includeSamples} setIncludeSamples={setIncludeSamples} filters={filters} setFilters={setFilters} />;
}
createRoot(document.getElementById("root")).render(<StrictMode><App /></StrictMode>);
