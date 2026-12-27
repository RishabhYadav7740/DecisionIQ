"use client";
import { useEffect, useState } from "react";
import { authConfigured, browserAuth } from "./supabase";

const origin = process.env.NEXT_PUBLIC_API_URL ?? (process.env.NODE_ENV === "development" ? "http://127.0.0.1:8000" : "");
export async function request(path: string, init: RequestInit = {}) {
  if (!origin) throw new Error("The API URL must be configured before connecting to DecisionIQ.");
  const headers = new Headers(init.headers);
  if (!path.startsWith("/demo/") && path !== "/preview" && authConfigured) {
    const { data } = await browserAuth().auth.getSession();
    if (data.session) headers.set("Authorization", "Bearer " + data.session.access_token);
  }
  let response: Response;
  try { response = await fetch(origin.replace(/\/$/, "") + "/api" + path, { ...init, headers }); }
  catch (error) {
    if (init.signal?.aborted) throw error;
    throw new Error("DecisionIQ could not reach the API. If the backend is waking up, try again shortly.");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(typeof body?.detail === "string" ? body.detail : "The request failed (" + response.status + ").");
  }
  return response;
}

export async function json<T>(path: string, value?: unknown, method = "POST") {
  const response = await request(path, value === undefined ? { method: method === "POST" ? "GET" : method } :
    { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) });
  return response.status === 204 ? undefined as T : await response.json() as T;
}

export function useResource<T>(path: string | null) {
  const [revision, setRevision] = useState(0);
  const key = path ? path + "|" + revision : "";
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>();
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    request(path, { signal: controller.signal }).then(response => response.json())
      .then(data => setResult({ key, data }))
      .catch(error => { if (!controller.signal.aborted) setResult({ key, error: error.message }); });
    return () => controller.abort();
  }, [path, key]);
  const visible = result?.key === key ? result : undefined;
  return { data: visible?.data, error: visible?.error, loading: Boolean(path && !visible), refresh: () => setRevision(n => n + 1) };
}

export type Citation = { name: string; content: string; page: number | null; position: number; similarity?: number };
export type AgentResult = { markdown: string; citations: Citation[]; generated: boolean };
export async function runAgent(path: string, payload: unknown, onStatus: (status: string) => void) {
  const response = await request(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(180_000) });
  if (!response.body) throw new Error("The agent response was empty.");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  let output: AgentResult | undefined;
  function consume(line: string) {
    if (!line.trim()) return;
    const event = JSON.parse(line);
    if (event.type === "error") throw new Error(event.message);
    if (event.type === "status") onStatus(event.message);
    if (event.type === "result") output = event as AgentResult;
  }
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      const lines = (pending + chunk.value).split("\n");
      pending = lines.pop() ?? "";
      lines.forEach(consume);
    }
    consume(pending);
  } finally { await reader.cancel().catch(() => undefined); }
  if (!output) throw new Error("The agent stopped before returning a result.");
  return output;
}
