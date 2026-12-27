"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, Sparkles, Sun, X, CheckCircle2 } from "lucide-react";
import { Brand } from "./brand";
import { Button, buttonVariants } from "./ui/button";
import { ErrorBox, Empty, noFilters, type Filters, type Item } from "./shared";
import { AnalyticsPage, ForecastPage } from "./analytics-pages";
import { DataPage } from "./data-page";
import { AssistantPage, DecisionPage, KnowledgePage, SettingsPage } from "./intelligence-pages";
import { useResource } from "@/lib/api";
import { browserAuth } from "@/lib/supabase";

import { sections, type Section } from '@/lib/sections';
export type WorkspaceProps = {
  demo: boolean; dataset: string; path: string | null; filters: Filters; setFilters: (filters: Filters) => void;
  notify: (message: string) => void; datasets: Item[]; refresh: () => void; selectDataset: (id: string) => void;
  base: string;
};

export function Workspace({ section, demo }: { section: Section; demo: boolean }) {
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dark, setDark] = useState(false);
  const [dataset, setDataset] = useState("");
  const [filters, setFilters] = useState(noFilters);
  const [toast, setToast] = useState("");
  const [email, setEmail] = useState("");
  const datasets = useResource<Item[]>(demo ? null : "/datasets");
  const selected = demo ? "demo" : datasets.data?.find(item => item.id === dataset)?.id ?? datasets.data?.[0]?.id ?? "";
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setDark(document.documentElement.dataset.theme === "dark");
      if (!demo) setDataset(localStorage.getItem("diq-selected") ?? "");
    });
    if (!demo) browserAuth().auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ""));
    return () => cancelAnimationFrame(id);
  }, [demo]);
  useEffect(() => { if (toast) { const timer = setTimeout(() => setToast(""), 4200); return () => clearTimeout(timer); } }, [toast]);
  function setTheme(value: boolean) {
    setDark(value);
    document.documentElement.dataset.theme = value ? "dark" : "light";
    localStorage.setItem("diq-theme", value ? "dark" : "light");
  }
  function selectDataset(id: string) {
    setDataset(id); setFilters(noFilters);
    if (id) localStorage.setItem("diq-selected", id);
    else localStorage.removeItem("diq-selected");
  }
  async function logout() {
    const { error } = await browserAuth().auth.signOut();
    if (error) { setToast(error.message); return; }
    localStorage.removeItem("diq-selected");
    router.replace("/auth/login");
  }
  const base = demo ? "/demo" : "/workspace";
  const path = demo ? "/demo" : selected ? "/datasets/" + selected : null;
  const page = sections[section];
  const props = { demo, dataset: selected, path, filters, setFilters, notify: setToast, datasets: datasets.data ?? [], refresh: datasets.refresh, selectDataset, base };
  function nav(key: Section) {
    const item = sections[key]; const Icon = item.icon;
    return <Link key={key} href={base + (key === "overview" ? "" : "/" + key)} title={item.name}
      aria-current={key === section ? "page" : undefined} className={"nav-item " + (key === section ? "nav-current" : "")} onClick={() => setMobileOpen(false)}><Icon size={18} /><span>{item.name}</span></Link>;
  }
  const needsData = ["overview", "analytics", "predictions", "assistant", "decisions"].includes(section);
  return <div className={"shell" + (collapsed ? " shell-collapsed" : "") + (mobileOpen ? " mobile-open" : "")}>
    <a className="skip-link" href="#main">Skip to content</a>
    {mobileOpen && <button className="mobile-overlay" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <aside className="sidebar">
      <div className="sidebar-brand"><Brand dark /><Button className="mobile-close" variant="ghost" size="icon" aria-label="Close menu" onClick={() => setMobileOpen(false)}><X size={19} /></Button></div>
      <div className="sidebar-context"><div className="workspace-mark">D</div><div><strong>{demo ? "Retail demo" : "My workspace"}</strong><small>{demo ? "Synthetic dataset" : "Private workspace"}</small></div></div>
      <nav aria-label="Workspace" className="workspace-nav"><div className="nav-heading">Workspace</div>{(["overview", "data", "analytics", "predictions"] as const).map(nav)}
        <div className="nav-heading nav-heading-second">Intelligence</div>{(["assistant", "knowledge", "decisions"] as const).map(nav)}</nav>
      <div className="sidebar-bottom">{nav("settings")}<div className="sidebar-account"><span>{demo ? "D" : (email[0] ?? "U").toUpperCase()}</span><div><strong>{demo ? "Demo visitor" : email || "Signed in"}</strong><small>{demo ? "Portfolio workspace" : "Your account"}</small></div>{!demo && <button title="Log out" aria-label="Log out" onClick={logout}><LogOut size={16} /></button>}</div></div>
    </aside>
    <div className="workspace-main">
      <header className="workspace-header">
        <div className="header-left"><Button variant="ghost" size="icon" className="desktop-toggle" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>{collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}</Button>
          <Button variant="ghost" size="icon" className="mobile-toggle" onClick={() => setMobileOpen(true)} aria-label="Open menu" aria-expanded={mobileOpen}><Menu size={21} /></Button>
          <span className="header-divider" /><span className="breadcrumbs">Workspace <ChevronDown size={12} className="breadcrumb-chevron" /> <strong>{page.name}</strong></span></div>
        <div className="header-actions">
          {demo ? <span className="status-badge"><i /> Demo mode</span> :
            <select aria-label="Active dataset" value={selected} onChange={event => selectDataset(event.target.value)}>{!selected && <option value="">No dataset</option>}{props.datasets.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>}
          <Button variant="outline" size="icon" aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} title={dark ? "Light mode" : "Dark mode"} onClick={() => setTheme(!dark)}>{dark ? <Sun size={17} /> : <Moon size={17} />}</Button>
          {demo && <Link href="/auth/login" className={buttonVariants({ variant: "outline", size: "small" }) + " header-login"}>Log in</Link>}
        </div>
      </header>
      <main id="main" className="content">
        <div className="page-intro"><div><h1>{page.title}</h1><p>{page.description}</p></div>{section === "overview" && <Link href={base + "/decisions"} className={buttonVariants()}><Sparkles size={16} /> Decision report</Link>}</div>
        <ErrorBox message={datasets.error} retry={datasets.refresh} />
        {needsData && !path && !datasets.loading && <Empty title="Add a dataset to get started" text="Upload a table with a date and revenue column." action={<Link className={buttonVariants()} href={base + "/data"}>Manage datasets</Link>} />}
        {((!needsData || !!path) || datasets.loading) && <>
          {(section === "overview" || section === "analytics") && <AnalyticsPage {...props} detailed={section === "analytics"} />}
          {section === "data" && <DataPage {...props} />}
          {section === "predictions" && <ForecastPage {...props} />}
          {section === "assistant" && <AssistantPage key={selected} {...props} />}
          {section === "knowledge" && <KnowledgePage {...props} />}
          {section === "decisions" && <DecisionPage key={selected} {...props} />}
          {section === "settings" && <SettingsPage {...props} email={email} dark={dark} setTheme={setTheme} logout={logout} />}
        </>}
      </main>
    </div>
    {toast && <div className="toast" role="status"><CheckCircle2 size={18} />{toast}<button aria-label="Dismiss notification" onClick={() => setToast("")}><X size={16} /></button></div>}
  </div>;
}
