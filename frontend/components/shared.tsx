"use client";
import { useState, type ReactNode } from "react";
import { AlertCircle, Search, Inbox, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./ui/button";

export type Row = Record<string, string | number | null | undefined>;
export type Item = { id: string; name: string; created_at?: string };
export type Filters = { start: string; end: string; category: string; product: string };
export const noFilters: Filters = { start: "", end: "", category: "", product: "" };
export function filtersQuery(filters: Filters, extra: Record<string, string> = {}) {
  const params = new URLSearchParams(Object.entries({ ...filters, ...extra }).filter(([, value]) => value));
  return params.size ? "?" + params : "";
}
export const errorText = (error: unknown) => error instanceof Error ? error.message : "Something went wrong.";
export function ErrorBox({ message, retry }: { message?: string; retry?: () => void }) {
  if (!message) return null;
  return <div className="callout callout-error" role="alert"><AlertCircle size={17} /> <span>{message}</span>{retry && <Button variant="outline" size="small" onClick={retry}>Try again</Button>}</div>;
}
export function Empty({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return <div className="panel empty"><div className="feature-icon"><Inbox size={22} /></div><strong>{title}</strong><p>{text}</p>{action}</div>;
}
export function Loading() { return <div className="skeleton-area" aria-label="Loading" role="status"><div /><div /><div /></div>; }
export function Panel({ title, subtitle, action, children, className = "" }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={"panel chart-panel " + className}><div className="panel-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</div>{children}</section>;
}
export function displayLabel(value: string) {
  if (value === "order_id") return "Order ID";
  return value.replaceAll("_", " ").replace(/^./, character => character.toUpperCase());
}
const quantity = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
export function number(value: unknown) { return typeof value === "number" ? quantity.format(value) : "—"; }

export function DataTable({ rows, columns, label = "Table" }: { rows: Row[]; columns?: string[]; label?: string }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const keys = columns ?? Object.keys(rows[0] ?? {});
  const visible = rows.filter(row => keys.some(key => String(row[key] ?? "").toLowerCase().includes(query.toLowerCase())));
  const count = Math.max(1, Math.ceil(visible.length / 10));
  const index = Math.min(page, count - 1);
  if (!rows.length) return <div className="table-empty">No rows to display.</div>;
  return <div className="table-widget"><label className="table-search"><Search size={16} /><input aria-label={"Search " + label} placeholder="Search rows" value={query} onChange={event => { setQuery(event.target.value); setPage(0); }} /></label>
    <div className="table-scroll"><table aria-label={label}><thead><tr>{keys.map(key => <th key={key} scope="col">{displayLabel(key)}</th>)}</tr></thead>
    <tbody>{visible.slice(index * 10, index * 10 + 10).map((row, i) => <tr key={i}>{keys.map(key => <td key={key}>{typeof row[key] === "number" ? number(row[key]) : row[key] ?? "—"}</td>)}</tr>)}</tbody></table></div>
    {visible.length === 0 && <div className="table-empty">No rows match your search.</div>}
    <div className="pagination"><span>{visible.length.toLocaleString()} rows</span><div><Button variant="ghost" size="icon" aria-label="Previous page" disabled={index === 0} onClick={() => setPage(index - 1)}><ChevronLeft size={16} /></Button><span>{index + 1} / {count}</span><Button variant="ghost" size="icon" aria-label="Next page" disabled={index + 1 >= count} onClick={() => setPage(index + 1)}><ChevronRight size={16} /></Button></div></div>
  </div>;
}
