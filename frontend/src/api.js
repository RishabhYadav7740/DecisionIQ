import { useEffect, useState } from "react";

const base = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

export async function api(path, body, signal) {
  let response;
  try {
    response = await fetch(base + "/api/" + path, body === undefined ? { signal } : body instanceof FormData
      ? { method: "POST", body, signal }
      : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error("Could not reach DecisionIQ. Check the connection and try again.");
  }
  if (!response.ok) {
    const problem = await response.json().catch(() => ({}));
    throw new Error(typeof problem.detail === "string" ? problem.detail
      : response.status === 413 ? "The dataset or file is too large." : "The request could not be completed.");
  }
  return response.headers.get("content-type")?.includes("json") ? response.json() : response.blob();
}

export function useApi(path, body) {
  const [state, setState] = useState({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api(path, body, controller.signal)
      .then(data => { if (!controller.signal.aborted) setState({ data, body, path, attempt }); })
      .catch(error => { if (!controller.signal.aborted) setState({ error: error.message, body, path, attempt }); });
    return () => controller.abort();
  }, [path, body, attempt]);
  const current = state.path === path && state.body === body && state.attempt === attempt;
  return { data: current ? state.data : undefined, error: current ? state.error : undefined,
    loading: !current, retry: () => setAttempt(n => n + 1) };
}

export const number = value => value == null ? "—" : new Intl.NumberFormat("en", { maximumFractionDigits: 2 }).format(value);
export const compact = value => new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
export const label = value => value.replaceAll("_", " ").replace(/^./, letter => letter.toUpperCase());

export function download(filename, contents, mime = "text/plain") {
  const url = URL.createObjectURL(contents instanceof Blob ? contents : new Blob([contents], { type: mime }));
  const anchor = Object.assign(document.createElement("a"), { href: url, download: filename });
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function csv(filename, rows) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  function cell(value) {
    let text = String(value ?? "");
    if (typeof value === "string" && /^\s*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  }
  download(filename, [keys.map(cell), ...rows.map(row => keys.map(key => cell(row[key])))].map(row => row.join(",")).join("\r\n"), "text/csv");
}
