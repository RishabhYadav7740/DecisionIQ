"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Menu, Moon, Sun, X } from "lucide-react";
import { sections, type Section } from "@/lib/sections";
import { AnalyticsPage, ForecastPage } from "./analytics-pages";
import { Brand } from "./brand";
import { DataPage } from "./data-page";
import { noFilters, type Filters } from "./shared";
import { Button } from "./ui/button";

export type WorkspaceProps = {
  filters: Filters;
  setFilters: (filters: Filters) => void;
};

export function Workspace({ section }: { section: Section }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dark, setDark] = useState(false);
  const [filters, setFilters] = useState(noFilters);
  const [toast, setToast] = useState("");
  const page = sections[section];

  useEffect(() => {
    const id = requestAnimationFrame(() => setDark(document.documentElement.dataset.theme === "dark"));
    return () => cancelAnimationFrame(id);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  function toggleTheme() {
    const value = !dark;
    setDark(value);
    document.documentElement.dataset.theme = value ? "dark" : "light";
    localStorage.setItem("diq-theme", value ? "dark" : "light");
  }

  return <div className={"shell" + (mobileOpen ? " mobile-open" : "")}>
    <a className="skip-link" href="#main">Skip to content</a>
    {mobileOpen && <button className="mobile-overlay" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <aside className="sidebar">
      <div className="sidebar-brand"><Brand dark /><Button className="mobile-close" variant="ghost" size="icon" aria-label="Close menu" onClick={() => setMobileOpen(false)}><X size={19} /></Button></div>
      <div className="sidebar-context"><div className="workspace-mark">S</div><div><strong>Sample shop</strong><small>Retail sales data</small></div></div>
      <nav aria-label="Dashboard" className="workspace-nav">
        {Object.entries(sections).map(([key, { name, icon: Icon }]) =>
          <Link key={key} href={key === "overview" ? "/demo" : "/demo/" + key} aria-current={key === section ? "page" : undefined}
            className={"nav-item " + (key === section ? "nav-current" : "")} onClick={() => setMobileOpen(false)}><Icon size={18} /><span>{name}</span></Link>
        )}
      </nav>
    </aside>
    <div className="workspace-main">
      <header className="workspace-header">
        <div className="header-left">
          <Button variant="ghost" size="icon" className="mobile-toggle" onClick={() => setMobileOpen(true)} aria-label="Open menu" aria-expanded={mobileOpen}><Menu size={21} /></Button>
          <span className="breadcrumbs"><strong>{page.name}</strong></span>
        </div>
        <div className="header-actions">
          <Button variant="outline" size="icon" aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} onClick={toggleTheme}>{dark ? <Sun size={17} /> : <Moon size={17} />}</Button>
        </div>
      </header>
      <main id="main" className="content">
        <div className="page-intro"><div><h1>{page.title}</h1><p>{page.description}</p></div></div>
        {(section === "overview" || section === "analytics") && <AnalyticsPage filters={filters} setFilters={setFilters} detailed={section === "analytics"} />}
        {section === "data" && <DataPage notify={setToast} />}
        {section === "predictions" && <ForecastPage filters={filters} setFilters={setFilters} />}
      </main>
    </div>
    {toast && <div className="toast" role="status"><CheckCircle2 size={18} />{toast}<button aria-label="Dismiss notification" onClick={() => setToast("")}><X size={16} /></button></div>}
  </div>;
}
