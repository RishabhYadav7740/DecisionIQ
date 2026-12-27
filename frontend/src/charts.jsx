import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { compact, number } from "./api";
import { Empty } from "./ui";

const colors = ["#10B981", "#292524", "#60A5FA", "#F59E0B", "#A78BFA", "#94A3B8"];
const tick = { fill: "#64748B", fontSize: 11 };
const tooltip = { border: "1px solid #E2E8F0", borderRadius: 10, boxShadow: "0 6px 20px #0f172a13" };
const chartMargin = { top: 10, right: 10, bottom: 0, left: 4 };

export function Trend({ rows, dataKey = "month", series, area = false }) {
  if (!rows.length) return <Empty>No data for this chart.</Empty>;
  const Chart = area ? AreaChart : LineChart;
  return <div className="chart"><ResponsiveContainer width="100%" height="100%" minWidth={0}>
    <Chart data={rows} margin={chartMargin} accessibilityLayer>
      <CartesianGrid vertical={false} stroke="#E2E8F0" strokeDasharray="4 4" />
      <XAxis dataKey={dataKey} tick={tick} tickLine={false} axisLine={false} minTickGap={24} />
      <YAxis width={48} tick={tick} tickLine={false} axisLine={false} tickFormatter={compact} />
      <Tooltip contentStyle={tooltip} formatter={value => number(value)} /><Legend iconType="circle" />
      {series.map(([id, name], i) => area
        ? <Area key={id} dataKey={id} name={name} stroke={colors[i]} fill={colors[i]} fillOpacity={.09} strokeWidth={2} type="monotone" isAnimationActive={false} />
        : <Line key={id} dataKey={id} name={name} stroke={colors[i]} strokeDasharray={i ? "5 3" : undefined} strokeWidth={2} dot={false} isAnimationActive={false} />)}
    </Chart>
  </ResponsiveContainer></div>;
}

export function Bars({ rows, dataKey = "month", series, horizontal = false }) {
  if (!rows.length) return <Empty>No data for this chart.</Empty>;
  return <div className="chart"><ResponsiveContainer width="100%" height="100%" minWidth={0}>
    <BarChart data={rows} layout={horizontal ? "vertical" : "horizontal"} margin={chartMargin} accessibilityLayer>
      <CartesianGrid horizontal={!horizontal} vertical={horizontal} stroke="#E2E8F0" strokeDasharray="4 4" />
      {horizontal ? <>
        <XAxis type="number" tick={tick} axisLine={false} tickLine={false} tickFormatter={compact} />
        <YAxis type="category" dataKey={dataKey} width={110} tick={tick} axisLine={false} tickLine={false} />
      </> : <>
        <XAxis dataKey={dataKey} tick={tick} axisLine={false} tickLine={false} minTickGap={22} />
        <YAxis width={48} tick={tick} axisLine={false} tickLine={false} tickFormatter={compact} />
      </>}
      <Tooltip contentStyle={tooltip} formatter={value => number(value)} /><Legend iconType="circle" />
      {series.map(([id, name], i) => <Bar key={id} dataKey={id} name={name} fill={colors[i]} radius={4} maxBarSize={34} isAnimationActive={false} />)}
    </BarChart>
  </ResponsiveContainer></div>;
}

export function CategoryMix({ rows }) {
  const positive = rows.filter(row => row.revenue > 0);
  const total = positive.reduce((sum, row) => sum + row.revenue, 0);
  if (!total) return <Empty>No positive category revenue to chart.</Empty>;
  const remainder = positive.slice(5).reduce((sum, row) => sum + row.revenue, 0);
  const groups = [...positive.slice(0, 5), ...(remainder ? [{ category: "Other categories", revenue: remainder }] : [])];
  return <div className="category-mix">
    <div className="donut"><ResponsiveContainer width="100%" height="100%" minWidth={0}><PieChart accessibilityLayer>
      <Pie data={groups} dataKey="revenue" nameKey="category" innerRadius="65%" outerRadius="90%" paddingAngle={2} stroke="none" isAnimationActive={false}>
        {groups.map((row, index) => <Cell key={row.category} fill={colors[index]} />)}
      </Pie><Tooltip formatter={value => number(value)} contentStyle={tooltip} />
    </PieChart></ResponsiveContainer><div className="donut-center"><b>{compact(total)}</b><small>Positive sales</small></div></div>
    <div className="mix-list">{groups.map((row, i) => <div key={row.category}><i style={{ background: colors[i] }} /><span>{row.category}</span><b>{number(100 * row.revenue / total)}%</b></div>)}</div>
  </div>;
}
