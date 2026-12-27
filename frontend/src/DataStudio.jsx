import { useState } from "react";
import { Download, UploadCloud } from "lucide-react";
import { api, csv, download, label, number } from "./api";
import { Card, ErrorBox, Table } from "./ui";

const checks = [["rows", "Rows"], ["duplicates", "Duplicates"], ["missing", "Missing cells"],
  ["invalid", "Invalid values"], ["outliers", "Potential outliers"], ["negative", "Negative values"]];
const count = (quality, field) => typeof quality[field] === "number" ? quality[field]
  : Object.values(quality[field] ?? {}).reduce((sum, n) => sum + n, 0);

export function DataStudio({ dataset, lastUpload, activate }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [mapping, setMapping] = useState({});
  const [dropDuplicates, setDropDuplicates] = useState(true);
  const [dropInvalid, setDropInvalid] = useState(false);
  const [cleaned, setCleaned] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  async function perform(action, work) {
    setBusy(action); setError(""); setStatus("");
    try { await work(); } catch (problem) { setError(problem.message); }
    finally { setBusy(""); }
  }
  function pick(event) {
    setFile(event.target.files?.[0] ?? null); setPreview(null); setCleaned(null); setError(""); setStatus("");
  }
  function form() {
    const data = new FormData();
    data.append("file", file);
    return data;
  }
  function inspect(event) {
    event.preventDefault();
    perform("preview", async () => {
      const result = await api("data/preview", form());
      setMapping(result.mapping); setPreview(result);
    });
  }
  function clean() {
    perform("clean", async () => {
      const data = form();
      data.append("cleaning", JSON.stringify({
        mapping: Object.fromEntries(Object.entries(mapping).filter(([, source]) => source)),
        remove_duplicates: dropDuplicates, drop_invalid_required: dropInvalid,
      }));
      const result = await api("data/clean", data);
      setCleaned(result);
      activate({ name: file.name, rows: result.rows });
      setStatus("Your cleaned dataset is active throughout the dashboard.");
    });
  }
  return <div className="stack">
    <ErrorBox error={error} />{status && <div className="notice success" role="status">{status}</div>}
    <div className="two">
      <Card title="Upload a dataset" detail="CSV or Excel (.xlsx) · up to 2 MB and 10,000 rows">
        <form className="stack" onSubmit={inspect}>
          <label className="upload"><UploadCloud size={23} /><b>{file?.name ?? "Choose a sales file"}</b><span>A date and revenue column are required.</span>
            <input type="file" aria-label="Choose a sales file" accept=".csv,.xlsx" disabled={!!busy} onChange={pick} />
          </label><button className="button primary self-start" disabled={!file || !!busy}>{busy === "preview" ? "Checking…" : "Preview file"}</button>
        </form>
      </Card>
      <Card title="Active dataset"><p><b>{dataset?.name ?? "Synthetic retail sample"}</b></p><p className="muted">{dataset ? number(dataset.rows.length) + " cleaned transactions" : "Bundled synthetic transactions"}</p>
        <div className="actions"><button className="button" onClick={() => perform("download", async () => download("retail-sample.csv", await api("data/sample")))} disabled={!!busy}><Download size={16} /> Download sample</button>
          {dataset && <button className="button" onClick={() => { activate(null); setStatus("The sample dataset is active."); }}>Use sample data</button>}
          {!dataset && lastUpload && <button className="button" onClick={() => { activate(lastUpload); setStatus("Your uploaded dataset is active."); }}>Use last upload</button>}
        </div><p className="caption">Uploaded datasets are retained in this tab for the session.</p>
      </Card>
    </div>
    {preview && <Card title="Review and clean" detail="Confirm how your columns map to sales fields. Negative amounts are retained for returns and refunds.">
      <div className="mapping">{preview.fields.map(field => <label key={field}>{label(field)}{["date", "revenue"].includes(field) && " *"}
        <select value={mapping[field] ?? ""} onChange={e => { setMapping({ ...mapping, [field]: e.target.value }); setCleaned(null); }}>
          <option value="">Not mapped</option>{preview.columns.map(column => <option key={column}>{column}</option>)}
        </select></label>)}</div>
      <div className="checks"><label><input type="checkbox" checked={dropDuplicates} onChange={e => setDropDuplicates(e.target.checked)} /> Remove exact duplicate rows</label>
        <label><input type="checkbox" checked={dropInvalid} onChange={e => setDropInvalid(e.target.checked)} /> Drop rows with missing or invalid date or revenue</label></div>
      <div className="actions"><button className="button primary" onClick={clean} disabled={!!busy || !mapping.date || !mapping.revenue}>{busy === "clean" ? "Cleaning…" : "Clean and use dataset"}</button>
        {cleaned && <button className="button" onClick={() => csv("cleaned-sales.csv", cleaned.rows)}><Download size={16} /> Download cleaned CSV</button>}</div>
    </Card>}
    {preview && <Card title="Data quality" detail="Outliers use an interquartile-range check and are retained.">
      <Table name="quality checks" rows={checks.map(([id, title]) => ({ check: title, before: count(cleaned?.before ?? preview.quality, id),
        ...(cleaned ? { after: count(cleaned.after, id) } : {}) }))} />
    </Card>}
    {(cleaned || preview) && <Card title={cleaned ? "Cleaned records preview" : "Uploaded records preview"}>
      <Table name="records preview" rows={cleaned ? cleaned.rows.slice(0, 16) : preview.sample} />
    </Card>}
  </div>;
}
