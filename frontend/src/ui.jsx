import { useState } from "react";
import { ArrowDownUp, ChevronLeft, ChevronRight, CircleAlert, Search } from "lucide-react";
import { label, number } from "./api";

export function Card({ title, detail, action, children, className = "" }) {
  return <section className={"card " + className}>
    {(title || action) && <header className="card-head"><div>{title && <h2>{title}</h2>}{detail && <p>{detail}</p>}</div>{action}</header>}
    {children}
  </section>;
}
export function ErrorBox({ error, retry }) {
  return error && <div className="notice error" role="alert"><CircleAlert size={17} /><span>{error}</span>{retry && <button className="button small" onClick={retry}>Retry</button>}</div>;
}
export function Loading() { return <div className="loading" role="status" aria-label="Loading"><i /><i /><i /></div>; }
export function Empty({ children }) { return <div className="empty">{children}</div>; }

export function Table({ rows, columns, name = "Results" }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState({ field: "", direction: 1 });
  const keys = columns ?? Object.keys(rows[0] ?? {});
  const list = rows.filter(row => keys.some(key => String(row[key] ?? "").toLowerCase().includes(query.toLowerCase())));
  if (sort.field) list.sort((a, b) => {
    const x = a[sort.field], y = b[sort.field];
    return sort.direction * (typeof x === "number" && typeof y === "number" ? x - y : String(x ?? "").localeCompare(String(y ?? "")));
  });
  const pages = Math.max(1, Math.ceil(list.length / 8));
  const index = Math.min(page, pages - 1);
  if (!rows.length) return <Empty>No rows are available.</Empty>;
  return <div className="table-area">
    <label className="search"><Search size={15} /><input value={query} onChange={e => { setQuery(e.target.value); setPage(0); }} placeholder="Search rows" aria-label={"Search " + name} /></label>
    <div className="table-scroll"><table aria-label={name}><thead><tr>{keys.map(key => <th key={key} scope="col" aria-sort={sort.field === key ? sort.direction === 1 ? "ascending" : "descending" : "none"}><button onClick={() => setSort({ field: key, direction: sort.field === key ? -sort.direction : 1 })}>{label(key)} <ArrowDownUp size={12} /></button></th>)}</tr></thead>
      <tbody>{list.slice(index * 8, index * 8 + 8).map((row, i) => <tr key={i}>{keys.map(key => <td key={key}>{typeof row[key] === "number" ? number(row[key]) : row[key] ?? "—"}</td>)}</tr>)}</tbody></table></div>
    {!list.length && <Empty>No rows match your search.</Empty>}
    <footer className="pagination"><small>{number(list.length)} rows</small><div>
      <button className="icon-button" aria-label="Previous page" disabled={!index} onClick={() => setPage(index - 1)}><ChevronLeft size={17} /></button><small>{index + 1} / {pages}</small>
      <button className="icon-button" aria-label="Next page" disabled={index + 1 >= pages} onClick={() => setPage(index + 1)}><ChevronRight size={17} /></button>
    </div></footer>
  </div>;
}

export function Sources({ sources }) {
  return sources?.length > 0 && <div className="sources"><h3>Sources</h3>{sources.map((source, i) => <details key={i}>
    <summary>[Source {i + 1}] {source.name} · {source.page ? "page " + source.page : "passage " + source.position}</summary>
    <p>{source.content}</p>
  </details>)}</div>;
}
