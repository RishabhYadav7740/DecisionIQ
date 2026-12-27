"use client";
import { useState } from "react";
import Link from "next/link";
import { Activity, AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, Banknote, CalendarDays, ChartNoAxesCombined, CircleDollarSign, Download, Percent, ShoppingBag, TrendingUp } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useResource } from "@/lib/api";
import { csv, download } from "@/lib/utils";
import { DataTable, Empty, ErrorBox, filtersQuery, Loading, noFilters, number, Panel, type Row } from "./shared";
import { Button } from "./ui/button";
import type { WorkspaceProps } from "./workspace";

type Overview = { totals: Record<string, number>; monthly: Row[]; yearly: Row[]; groups: Record<string, Row[]>; inventory: Row[]; distribution: Row[]; rows: number; options: { min: string; max: string; category?: string[]; product?: string[] } };
type Forecast = { message?: string; historical?: Row[]; future?: Row[]; evaluation?: Row[]; metrics?: Scores; baseline?: Scores; forecast_total?: number; train_weeks?: number; test_weeks?: number };
type Scores = { mae: number; rmse: number; r2: number | null };
type Anomalies = { count: number | null; items: Row[]; features: string[]; message?: string };
const shades = ["#3463e9", "#42af92", "#f3ad48", "#899bf3", "#8269c8", "#54bcd3"];
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const grid = "var(--grid)";
const axis = "var(--muted)";
const tooltip = { backgroundColor: "var(--surface)", border: "1px solid var(--border)", borderRadius: 9, color: "var(--ink)" };
const dateLabel = (iso: string) => /^\d{4}-\d{2}/.test(iso) ? new Intl.DateTimeFormat("en", { month: "short", ...(iso.length > 7 ? { day: "numeric" } : { year: "2-digit" }), timeZone: "UTC" }).format(new Date(iso.length === 7 ? iso + "-01T00:00:00Z" : iso + "T00:00:00Z")) : iso;

function FilterBar({ data, props, children }: { data?: Overview; props: WorkspaceProps; children?: React.ReactNode }) {
  const { filters, setFilters } = props;
  const options = data?.options;
  return <div className="filter-bar">
    <div className="dataset-indicator"><span className="dataset-dot" />{props.demo ? "Retail Business Dataset" : props.datasets.find(item => item.id === props.dataset)?.name ?? "Active dataset"}</div>
    <div className="filters">
      <label className="date-filter" title="Start date"><CalendarDays size={15} /><input aria-label="Start date" type="date" value={filters.start} min={options?.min} max={filters.end || options?.max} onChange={event => setFilters({ ...filters, start: event.target.value })} /></label>
      <label className="date-filter" title="End date"><input aria-label="End date" type="date" value={filters.end} min={filters.start || options?.min} max={options?.max} onChange={event => setFilters({ ...filters, end: event.target.value })} /></label>
      {!!options?.category?.length && <select aria-label="Category" value={filters.category} onChange={event => setFilters({ ...filters, category: event.target.value })}><option value="">All categories</option>{options.category.map(value => <option key={value}>{value}</option>)}</select>}
      {!!options?.product?.length && <select aria-label="Product" value={filters.product} onChange={event => setFilters({ ...filters, product: event.target.value })}><option value="">All products</option>{options.product.map(value => <option key={value}>{value}</option>)}</select>}
      {Object.values(filters).some(Boolean) && <Button variant="ghost" size="small" onClick={() => setFilters(noFilters)}>Reset</Button>}{children}
    </div>
  </div>;
}
const kpis = [
  { field: "revenue", label: "Total revenue", icon: CircleDollarSign, color: "blue" },
  { field: "expenses", label: "Total expenses", icon: Banknote, color: "amber" },
  { field: "profit", label: "Net profit", icon: TrendingUp, color: "green" },
  { field: "margin", label: "Profit margin", icon: Percent, color: "violet" },
  { field: "orders", label: "Total orders", icon: ShoppingBag, color: "blue" },
  { field: "growth", label: "Sales growth", icon: ChartNoAxesCombined, color: "green" },
  { field: "predicted", label: "Forecast sales", icon: Activity, color: "violet" },
  { field: "anomalies", label: "Detected anomalies", icon: AlertTriangle, color: "amber" },
];
function KPI({ values, demo }: { values: Record<string, number | undefined>; demo: boolean }) {
  return <div className="kpi-grid">{kpis.filter(card => typeof values[card.field] === "number").map(({ field, label, icon: Icon, color }) => <div className="panel kpi" key={field}>
    <div className="kpi-head"><span>{label}</span><span className={"kpi-icon " + color}><Icon size={17} /></span></div>
    <strong>{field === "growth" && values[field]! > 0 ? "+" : ""}{demo && ["revenue", "expenses", "profit", "predicted"].includes(field) ? "$" : ""}{number(values[field])}{["margin", "growth"].includes(field) ? "%" : ""}</strong>
    <div className="kpi-caption">{field === "growth" ? <span className={values[field]! >= 0 ? "delta positive" : "delta negative"}>{values[field]! >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />} Latest month vs prior</span> :
      field === "predicted" ? "Next 4 complete weeks · estimate" : field === "anomalies" ? "Flagged for review" :
        field === "orders" ? "Distinct order IDs" : field === "margin" ? "Profit as a share of revenue" : "Across selected dates"}</div>
  </div>)}</div>;
}
function Legend({ labels }: { labels: { name: string; color: string }[] }) {
  return <div className="legend">{labels.map(({ name, color }) => <span key={name}><i style={{ background: color }} />{name}</span>)}</div>;
}
const tick = { fill: axis, fontSize: 11 };
const chartMargin = { top: 10, right: 12, left: 0, bottom: 0 };
function Trend({ rows, profit }: { rows: Row[]; profit: boolean }) {
  const labels = [{ name: "Revenue", color: shades[0] }, ...(profit ? [{ name: "Net profit", color: shades[1] }] : [])];
  return <Panel title="Revenue and profit trends" subtitle="Monthly performance over the selected period" action={<Legend labels={labels} />}>
    <div className="chart"><ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <AreaChart data={rows} margin={chartMargin} accessibilityLayer>
        <defs><linearGradient id="revenue-area" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#5276f3" stopOpacity=".18" /><stop offset="100%" stopColor="#5276f3" stopOpacity=".02" /></linearGradient></defs>
        <CartesianGrid stroke={grid} vertical={false} strokeDasharray="4 4" />
        <XAxis dataKey="month" tickFormatter={dateLabel} axisLine={false} tickLine={false} tick={tick} minTickGap={24} />
        <YAxis tickFormatter={compact.format} axisLine={false} tickLine={false} tick={tick} width={53} />
        <Tooltip contentStyle={tooltip} labelFormatter={label => dateLabel(String(label ?? ""))} formatter={value => number(value)} />
        <Area type="monotone" dataKey="revenue" name="Revenue" stroke={shades[0]} strokeWidth={2.5} fill="url(#revenue-area)" isAnimationActive={false} />
        {profit && <Area type="monotone" dataKey="profit" name="Net profit" stroke={shades[1]} strokeWidth={2} fill="transparent" isAnimationActive={false} />}
      </AreaChart>
    </ResponsiveContainer></div>
  </Panel>;
}
function Category({ rows }: { rows: Row[] }) {
  const positive = rows.filter(row => typeof row.revenue === "number" && row.revenue > 0);
  const total = positive.reduce((sum, row) => sum + Number(row.revenue), 0);
  return <Panel title="Sales by category" subtitle="Share of positive category revenue">
    {positive.length ? <><div className="donut"><ResponsiveContainer width="100%" height="100%" minWidth={0}><PieChart accessibilityLayer>
      <Pie data={positive} dataKey="revenue" nameKey="category" innerRadius={51} outerRadius={72} paddingAngle={3} stroke="none" isAnimationActive={false}>{positive.map((row, i) => <Cell key={row.category} fill={shades[i % shades.length]} />)}</Pie>
      <Tooltip contentStyle={tooltip} formatter={value => number(value)} /></PieChart></ResponsiveContainer><div><strong>{compact.format(total)}</strong><small>Category sales</small></div></div>
      <div className="category-legend">{positive.slice(0, 6).map((row, i) => <div key={row.category}><i style={{ backgroundColor: shades[i % shades.length] }} /><span>{row.category}</span><strong>{(100 * Number(row.revenue) / total).toFixed(1)}%</strong></div>)}</div></> :
      <div className="table-empty">No positive category revenue for this view.</div>}
  </Panel>;
}
function Bars({ rows, keys, x, title, subtitle }: { rows: Row[]; keys: string[]; x: string; title: string; subtitle: string }) {
  return <Panel title={title} subtitle={subtitle}><div className="chart chart-short"><ResponsiveContainer width="100%" height="100%" minWidth={0}><BarChart data={rows} margin={chartMargin} accessibilityLayer>
    <CartesianGrid stroke={grid} vertical={false} strokeDasharray="4 4" /><XAxis dataKey={x} axisLine={false} tickLine={false} tick={tick} minTickGap={18} tickFormatter={x === "month" ? dateLabel : undefined} />
    <YAxis axisLine={false} tickLine={false} width={45} tick={tick} tickFormatter={compact.format} /><Tooltip contentStyle={tooltip} formatter={value => number(value)} />
    {keys.map((key, index) => <Bar dataKey={key} key={key} name={key[0].toUpperCase() + key.slice(1)} fill={shades[index]} radius={[4, 4, 0, 0]} maxBarSize={42} isAnimationActive={false} />)}
  </BarChart></ResponsiveContainer></div>{keys.length > 1 && <Legend labels={keys.map((key, index) => ({ name: key, color: shades[index] }))} />}</Panel>;
}
function ForecastChart({ rows, evaluation = false }: { rows: Row[]; evaluation?: boolean }) {
  const labels = [{ name: "Actual sales", color: shades[0] }, { name: "Estimated sales", color: shades[1] }, ...(evaluation ? [{ name: "Last-value baseline", color: shades[2] }] : [])];
  return <><div className="chart"><ResponsiveContainer width="100%" height="100%" minWidth={0}><LineChart data={rows} margin={chartMargin} accessibilityLayer>
    <CartesianGrid stroke={grid} vertical={false} strokeDasharray="4 4" />
    <XAxis dataKey="date" axisLine={false} tickLine={false} tick={tick} tickFormatter={dateLabel} minTickGap={28} />
    <YAxis axisLine={false} tickLine={false} width={55} tick={tick} tickFormatter={compact.format} />
    <Tooltip contentStyle={tooltip} labelFormatter={label => dateLabel(String(label ?? ""))} formatter={value => number(value)} />
    <Line dataKey="actual" name="Actual sales" stroke={shades[0]} strokeWidth={2.5} dot={false} isAnimationActive={false} />
    <Line dataKey="predicted" name="Estimated sales" stroke={shades[1]} strokeWidth={2.5} strokeDasharray="6 4" dot={{ r: 2 }} isAnimationActive={false} />
    {evaluation && <Line dataKey="baseline" name="Last-value baseline" stroke={shades[2]} strokeWidth={2} dot={false} isAnimationActive={false} />}
  </LineChart></ResponsiveContainer></div><Legend labels={labels} /></>;
}
export function AnalyticsPage(props: WorkspaceProps & { detailed: boolean }) {
  const query = filtersQuery(props.filters);
  const overview = useResource<Overview>(props.path ? props.path + "/overview" + query : null);
  const options = useResource<Overview>(props.path ? props.path + "/overview" : null);
  const predictions = useResource<Forecast>(props.path && !props.detailed ? props.path + "/forecast" + query : null);
  const alerts = useResource<Anomalies>(props.path && !props.detailed ? props.path + "/anomalies" + query : null);
  const data = overview.data;
  const month = data?.monthly ?? [];
  const products = data?.groups.product ?? [];
  const future = predictions.data?.future ?? [];
  const historical = predictions.data?.historical?.slice(-16) ?? [];
  const preview = [...historical.slice(0, -1), ...(historical.length ? [{ ...historical.at(-1), predicted: historical.at(-1)?.actual }] : []), ...future];
  return <div className="page-stack">
    <FilterBar data={options.data ?? data} props={props}>{props.detailed && !!data?.rows && <Button variant="outline" onClick={() => download(csv(month), "monthly-business-analytics.csv")}><Download size={15} /> Export CSV</Button>}</FilterBar>
    <ErrorBox message={overview.error} retry={overview.refresh} />
    {overview.loading && <Loading />}
    {data && !data.rows && <Empty title="No matching transactions" text="Adjust the date, category or product filters to see results." />}
    {!!data?.rows && <>
      <KPI values={{ ...data.totals, predicted: predictions.data?.forecast_total, anomalies: alerts.data?.count ?? undefined }} demo={props.demo} />
      <div className="analytics-grid">
        <Trend rows={month} profit={data.totals.profit !== undefined} />
        {data.groups.category && <Category rows={data.groups.category} />}
      </div>
      <div className="two-grid">
        {!!products.length && <Panel title="Top-performing products" subtitle="Ranked by total revenue"><div className="product-list">{products.slice(0, 5).map((row, i) => <div className="product-row" key={row.product}><span className="product-rank">{i + 1}</span><div><strong>{row.product}</strong><div className="product-track"><i style={{ width: Math.max(0, Math.min(100, Number(row.revenue) / Math.max(1, Number(products[0].revenue)) * 100)) + "%" }} /></div></div><b>{number(row.revenue)}</b></div>)}</div></Panel>}
        {data.totals.expenses !== undefined && <Bars rows={month} keys={["revenue", "expenses"]} x="month" title="Revenue vs. expenses" subtitle="Monthly revenue and operating expenses" />}
        <Bars rows={data.distribution} keys={["rows"]} x="band" title="Sales distribution" subtitle="Transaction counts grouped by revenue range" />
        {!props.detailed && <Panel title="Forecast preview" subtitle="Weekly sales estimate" action={<Link href={props.base + "/predictions"} className="text-link panel-link">View forecast <ArrowRight size={14} /></Link>}>
          {predictions.loading ? <Loading /> : predictions.error ? <ErrorBox message={predictions.error} retry={predictions.refresh} /> :
            future.length ? <ForecastChart rows={preview} /> : <div className="table-empty">{predictions.data?.message ?? "Forecast is unavailable."}</div>}
        </Panel>}
      </div>
      {!props.detailed && <Panel title="Recent business alerts" subtitle="Unusual transactions in the current selection" action={<Link href={props.base + "/predictions"} className="text-link panel-link">Review anomalies <ArrowRight size={14} /></Link>}>
        <ErrorBox message={alerts.error} retry={alerts.refresh} />{alerts.loading ? <Loading /> : alerts.data?.items.length ?
          <div className="alert-list">{[...alerts.data.items].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 4).map((row, index) => <div key={index}><span className="kpi-icon amber"><AlertTriangle size={16} /></span><div><strong>{row.product ?? row.order_id ?? "Unusual transaction"}</strong><small>{row.date} · review source record</small></div><strong>{number(row.revenue)}</strong></div>)}</div> :
          <div className="table-empty">{alerts.data?.message ?? "No unusual transactions to display."}</div>}
      </Panel>}
      {props.detailed && <>
        <Panel title="Monthly breakdown" subtitle="Revenue, expenses and profitability by month"><DataTable rows={month} label="monthly breakdown" /></Panel>
        <Panel title="Yearly breakdown"><DataTable rows={data.yearly} label="yearly breakdown" /></Panel>
        {Object.entries(data.groups).map(([key, rows]) => <Panel key={key} title={key[0].toUpperCase() + key.slice(1) + " performance"} action={<Button variant="outline" size="small" onClick={() => download(csv(rows), key + "-performance.csv")}><Download size={14} /> CSV</Button>}><DataTable rows={rows} label={key + " performance"} /></Panel>)}
        {!!data.inventory.length && <Panel title="Inventory snapshots" subtitle="Latest recorded inventory per product in this selection"><DataTable rows={data.inventory} label="inventory" /></Panel>}
      </>}
    </>}
  </div>;
}

export function ForecastPage(props: WorkspaceProps) {
  const [horizon, setHorizon] = useState("4");
  const options = useResource<Overview>(props.path ? props.path + "/overview" : null);
  const forecast = useResource<Forecast>(props.path ? props.path + "/forecast" + filtersQuery(props.filters, { horizon }) : null);
  const unusual = useResource<Anomalies>(props.path ? props.path + "/anomalies" + filtersQuery(props.filters) : null);
  const result = forecast.data;
  const recent = result?.historical?.slice(-28) ?? [];
  const future = [...recent.slice(0, -1), ...(recent.length ? [{ ...recent.at(-1), predicted: recent.at(-1)?.actual }] : []), ...(result?.future ?? [])];
  return <div className="page-stack"><FilterBar data={options.data} props={props} />
    <ErrorBox message={forecast.error} retry={forecast.refresh} />
    <Panel title="Sales forecast" subtitle="Random Forest · Sunday-ending weeks · estimates" action={<label className="inline-label">Horizon<select aria-label="Forecast horizon" value={horizon} onChange={event => setHorizon(event.target.value)}>{[1, 2, 4, 8, 12].map(n => <option key={n} value={n}>{n} {n === 1 ? "week" : "weeks"}</option>)}</select></label>}>
      {forecast.loading ? <Loading /> : result?.future ? <><div className="forecast-total"><strong>{number(result.forecast_total)}</strong><span>Estimated sales over the next {horizon} {horizon === "1" ? "week" : "weeks"}</span></div><ForecastChart rows={future} /></> : <div className="table-empty">{result?.message ?? "Forecast is unavailable."}</div>}
    </Panel>
    {result?.metrics && result.baseline && <>
      <Panel title="Forecast evaluation" subtitle={result.train_weeks + " historical weeks before the " + result.test_weeks + "-week chronological holdout"}>
        <div className="score-grid">{(["mae", "rmse", "r2"] as const).map(key => <div key={key}><span>{key === "r2" ? "R²" : key.toUpperCase()}</span><strong>{number(result.metrics?.[key])}</strong><small>Baseline {number(result.baseline?.[key])}</small></div>)}</div>
        {result.metrics.mae > result.baseline.mae && <div className="info-strip"><AlertTriangle size={16} />The last-value baseline had lower MAE on the holdout. Review the forecast before using it for planning.</div>}
        <ForecastChart rows={result.evaluation ?? []} evaluation />
      </Panel>
      <Panel title="Weekly sales estimates" action={<Button variant="outline" onClick={() => download(csv(result.future ?? []), "sales-estimates.csv")}><Download size={15} /> Export</Button>}><DataTable rows={result.future ?? []} label="sales estimates" /></Panel>
    </>}
    <Panel title="Anomaly detection" subtitle="Isolation Forest · unusual observations requiring review">
      <ErrorBox message={unusual.error} retry={unusual.refresh} />{unusual.loading ? <Loading /> : unusual.data && <>
        <div className="info-strip"><AlertTriangle size={16} />{unusual.data.message ?? (number(unusual.data.count) + " flagged · features: " + unusual.data.features.join(", ") + " · higher scores are more unusual")}</div>
        <DataTable rows={unusual.data.items} label="anomaly observations" />
      </>}
    </Panel>
  </div>;
}
