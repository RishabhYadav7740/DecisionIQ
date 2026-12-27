"use client";
import { useState, type FormEvent } from "react";
import { ArrowRight, Check, Download, FileSpreadsheet, Trash2, UploadCloud } from "lucide-react";
import { json, request, useResource } from "@/lib/api";
import { download } from "@/lib/utils";
import { Button } from "./ui/button";
import { DataTable, displayLabel, ErrorBox, errorText, Loading, number, Panel, type Item, type Row } from "./shared";
import type { WorkspaceProps } from "./workspace";

type Quality = { rows: number; duplicates: number; missing: Record<string, number>; invalid: Record<string, number>; negative: Record<string, number>; saved_rows?: number };
type Preview = { columns: string[]; mapping: Record<string, string>; fields: string[]; sample: Row[]; quality: Quality };
type DownloadDetails = { sample: Row[]; rows: number };
type Dataset = Item & { quality?: Quality };

export function DataPage(props: WorkspaceProps) {
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<Preview>();
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [duplicates, setDuplicates] = useState(false);
  const [invalidRows, setInvalidRows] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState("");
  const active = useResource<DownloadDetails>(props.path ? props.path + "/overview" : null);
  async function perform(label: string, action: () => Promise<void>) {
    setBusy(label); setError("");
    try { await action(); }
    catch (err) { setError(errorText(err)); }
    finally { setBusy(""); }
  }
  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    void perform("review", async () => {
      const form = new FormData(); form.append("file", file);
      const response = await request("/preview", { method: "POST", body: form });
      const result: Preview = await response.json();
      setPreview(result); setMapping(result.mapping);
    });
  }
  function save() {
    if (!file) return;
    void perform("save", async () => {
      const form = new FormData(); form.append("file", file);
      form.append("cleaning", JSON.stringify({ mapping: Object.fromEntries(Object.entries(mapping).filter(([, value]) => value)), remove_duplicates: duplicates, drop_invalid_required: invalidRows }));
      const response = await request(props.demo ? "/demo/clean" : "/datasets", { method: "POST", body: form });
      if (props.demo) {
        download(await response.blob(), "cleaned-dataset.csv"); props.notify("Cleaned dataset downloaded.");
      } else {
        const item: Item = await response.json();
        props.selectDataset(item.id); props.refresh(); props.notify("Dataset imported.");
        setPreview(undefined); setFile(undefined);
      }
    });
  }
  function remove(id: string) {
    void perform(id, async () => {
      await json("/datasets/" + id, undefined, "DELETE");
      if (id === props.dataset) props.selectDataset("");
      props.refresh(); setConfirm(""); props.notify("Dataset deleted.");
    });
  }
  async function exportData() {
    if (!props.path) return;
    await perform("download", async () => {
      const response = await request(props.path! + "/data");
      download(await response.blob(), props.demo ? "synthetic-retail.csv" : "cleaned-dataset.csv");
      props.notify("Dataset downloaded.");
    });
  }
  const quality = preview?.quality;
  return <div className="page-stack">
    <ErrorBox message={error} />
    <div className="two-grid">
      <Panel title="Upload dataset" subtitle="CSV or XLSX · up to 4 MB and 10,000 data rows">
        <form className="form-stack" onSubmit={review}><label className="upload-area"><UploadCloud size={28} /><strong>{file?.name ?? "Choose a dataset file"}</strong><span>CSV or Excel workbook</span>
          <input type="file" accept=".csv,.xlsx" aria-label="Choose a dataset file" onChange={event => { setFile(event.target.files?.[0]); setPreview(undefined); setDuplicates(false); setInvalidRows(false); setError(""); }} /></label>
          <div className="form-actions"><Button type="submit" disabled={!file || !!busy}>Preview and validate <ArrowRight size={15} /></Button></div>
        </form>
      </Panel>
      <Panel title="Saved datasets" subtitle={props.demo ? "Synthetic retail data for exploring the demo" : "Switch datasets or remove files from your workspace"}>
        {props.demo ? <div className="item-row"><span className="kpi-icon blue"><FileSpreadsheet size={18} /></span><div><strong>Retail Business Dataset</strong><small>{active.data ? number(active.data.rows) + " synthetic transactions" : "Synthetic retail transactions"}</small></div><span className="status-badge"><i /> Active</span></div> :
          props.datasets.length ? props.datasets.map((entry: Dataset) => <div key={entry.id} className="item-row"><span className="kpi-icon blue"><FileSpreadsheet size={17} /></span><div><strong>{entry.name}</strong><small>{number(entry.quality?.saved_rows)} rows</small></div>
            {confirm === entry.id ? <><Button variant="danger" size="small" onClick={() => remove(entry.id)} disabled={!!busy}>Delete</Button><Button variant="ghost" size="small" onClick={() => setConfirm("")}>Cancel</Button></> :
              <><Button variant="outline" size="small" onClick={() => props.selectDataset(entry.id)} disabled={entry.id === props.dataset}>{entry.id === props.dataset ? "Active" : "Select"}</Button><Button variant="ghost" size="icon" aria-label={"Delete " + entry.name} onClick={() => setConfirm(entry.id)}><Trash2 size={16} /></Button></>}
          </div>) : <div className="table-empty">No datasets saved.</div>}
        {props.demo && <div className="info-strip">Demo uploads can be previewed and downloaded after cleaning. The analytics pages use the bundled sample.</div>}
      </Panel>
    </div>
    {preview && quality && <>
      <Panel title="Map business fields" subtitle="Date and revenue are required. Review the suggested mapping, then choose any cleaning steps.">
        <div className="map-grid">{preview.fields.map(field => <label key={field}>{displayLabel(field)}{["date", "revenue"].includes(field) ? " *" : ""}
          <select value={mapping[field] ?? ""} onChange={event => setMapping({ ...mapping, [field]: event.target.value })}><option value="">Unmapped</option>{preview.columns.map(column => <option key={column}>{column}</option>)}</select></label>)}</div>
        <div className="info-strip">{number(quality.rows)} rows · {number(quality.duplicates)} exact duplicates · negative amounts can be legitimate refunds and are preserved.</div>
        <div className="check-group"><label><input type="checkbox" checked={duplicates} onChange={event => setDuplicates(event.target.checked)} /> Remove exact duplicate rows</label>
          <label><input type="checkbox" checked={invalidRows} onChange={event => setInvalidRows(event.target.checked)} /> Drop rows with invalid or missing date or revenue</label></div>
        <div className="form-actions"><Button disabled={!!busy || !mapping.date || !mapping.revenue} onClick={save}><Check size={16} /> {busy === "save" ? "Cleaning…" : props.demo ? "Clean and download" : "Clean and save dataset"}</Button></div>
      </Panel>
      <Panel title="Data quality checks" subtitle="Invalid and negative values are counted for automatically recognized columns. The final mapping is validated on import.">
        <DataTable label="data quality" rows={[
          ...Object.entries(quality.missing).map(([field, count]) => ({ field, check: "Missing values", count })),
          ...Object.entries(quality.invalid).map(([field, count]) => ({ field: displayLabel(field), check: "Invalid type", count })),
          ...Object.entries(quality.negative).map(([field, count]) => ({ field: displayLabel(field), check: "Negative number", count })),
        ]} />
      </Panel>
      <Panel title="Upload preview"><DataTable rows={preview.sample} label="upload preview" /></Panel>
    </>}
    {active.loading && <Loading />}
    <ErrorBox message={active.error} retry={active.refresh} />
    {active.data && <Panel title="Active dataset preview" subtitle={"First " + active.data.sample.length + " rows · " + number(active.data.rows) + " total"} action={<Button variant="outline" disabled={!!busy} onClick={exportData}><Download size={16} /> Download CSV</Button>}><DataTable rows={active.data.sample} label="active dataset" /></Panel>}
  </div>;
}
