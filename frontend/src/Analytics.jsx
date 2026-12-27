import { Activity, ArrowDownRight, ArrowUpRight, CircleDollarSign, Download, Percent, ShoppingBag, Wallet, ChartNoAxesCombined } from "lucide-react";
import { Bars, CategoryMix, Trend } from "./charts";
import { Card, Empty, Table } from "./ui";
import { csv, number } from "./api";

const indicators = [
  ["revenue", "Total revenue", CircleDollarSign], ["profit", "Net profit", Wallet],
  ["margin", "Profit margin", Percent], ["orders", "Total orders", ShoppingBag],
  ["growth", "Sales growth", ChartNoAxesCombined], ["expenses", "Total expenses", Activity],
];

export const metrics = [["revenue", "Revenue"], ["profit", "Net profit"], ["cost", "Cost of goods"], ["expenses", "Operating expenses"]];
const available = (data, keys) => metrics.filter(([key]) => keys.includes(key) && data.totals[key] !== undefined);

export function Overview({ data, isSample }) {
  if (!data.rows) return <Card><Empty>No transactions match these filters. Adjust the date range or reset the filters.</Empty></Card>;
  const top = data.groups.product?.slice(0, 5);
  const leader = data.groups.category?.[0];
  const smallest = data.groups.product?.length < 100 ? data.groups.product.at(-1) : null;
  const growth = data.totals.growth;
  const expenses = available(data, ["revenue", "cost", "expenses"]);
  const trend = available(data, ["revenue", "profit"]);
  return <div className="stack">
    <div className="kpi-grid">{indicators.map(([id, text, Icon]) => <div className="kpi card" key={id}>
      <div><span>{text}</span><Icon size={17} /></div>
      <strong className={["growth", "profit", "margin"].includes(id) && data.totals[id] < 0 ? "negative" : ""}>{data.totals[id] != null && isSample && ["revenue", "profit", "expenses"].includes(id) ? "$" : ""}{number(data.totals[id])}{data.totals[id] != null && ["margin", "growth"].includes(id) ? "%" : ""}</strong>
      {data.totals[id] == null && <small>Unavailable in this selection</small>}
      {id === "growth" && growth != null && <small>Last two consecutive months</small>}
    </div>)}</div>
    <div className="dashboard-grid"><Card title="Revenue and profit" detail="Monthly trend for the selected period"><Trend rows={data.monthly} series={trend} area /></Card>
      <Card title="Sales by category"><CategoryMix rows={data.groups.category ?? []} /></Card></div>
    <div className="two"><Card title="Top products" detail="Ranked by total revenue">
      {top?.length ? <div className="ranked">{top.map(row => <div key={row.product}><div><span>{row.product}</span><b>{number(row.revenue)}</b></div>
        <i><span style={{ width: Math.max(0, Math.min(100, row.revenue / (top[0].revenue || 1) * 100)) + "%" }} /></i></div>)}</div> : <Empty>Map a product column to view rankings.</Empty>}
    </Card><Card title="Revenue versus costs and expenses"><Bars rows={data.monthly} series={expenses} /></Card></div>
    <Card title="Business insights"><div className="insights">
      {growth != null && <div>{growth >= 0 ? <ArrowUpRight size={18} /> : <ArrowDownRight size={18} />}<p>Revenue {growth >= 0 ? "rose" : "fell"} <b>{number(Math.abs(growth))}%</b> between the latest two months in view.</p></div>}
      {leader && <div><Activity size={18} /><p><b>{leader.category}</b> led categories with revenue of <b>{number(leader.revenue)}</b>.</p></div>}
      {smallest && data.groups.product.length > 1 && <div><ShoppingBag size={18} /><p><b>{smallest.product}</b> recorded the lowest product revenue at <b>{number(smallest.revenue)}</b>.</p></div>}
      {growth == null && !leader && !smallest && <Empty>Additional months or product fields are needed for these comparisons.</Empty>}
    </div></Card>
  </div>;
}

export function Analytics({ data }) {
  if (!data.rows) return <Card><Empty>No transactions match the selected filters.</Empty></Card>;
  const profitability = available(data, ["profit", "cost", "expenses"]);
  const groups = ["product", "category", "region"].filter(key => data.groups[key]?.length);
  return <div className="stack"><div className="two">
    <Card title="Profitability and expenses" detail="Monthly values from the selected records">
      {profitability.length ? <Trend rows={data.monthly} series={profitability} /> : <Empty>Map costs, expenses or profit to see a breakdown.</Empty>}
    </Card>
    <Card title={data.groups.region?.length ? "Revenue by region" : "Revenue by product"}>
      <Bars rows={(data.groups.region ?? data.groups.product ?? []).slice(0, 7)} dataKey={data.groups.region ? "region" : "product"} series={[["revenue", "Revenue"]]} horizontal />
    </Card>
  </div><Card title="Monthly breakdown" action={<button className="button" onClick={() => csv("monthly-results.csv", data.monthly)}><Download size={15} /> Export CSV</button>}><Table rows={data.monthly} name="monthly results" /></Card>
    {groups.map(key => <Card key={key} title={key.charAt(0).toUpperCase() + key.slice(1) + " performance"} action={<button className="button" onClick={() => csv(key + "-results.csv", data.groups[key])}><Download size={15} /> Export CSV</button>}><Table rows={data.groups[key]} name={key + " results"} /></Card>)}
  </div>;
}
