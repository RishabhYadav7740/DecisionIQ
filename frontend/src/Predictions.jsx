import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { csv, number, useApi } from "./api";
import { Trend } from "./charts";
import { Card, Empty, ErrorBox, Loading, Table } from "./ui";

export function Predictions({ selection }) {
  const [horizon, setHorizon] = useState(4);
  const [sensitivity, setSensitivity] = useState(.02);
  const body = useMemo(() => ({ ...selection, horizon, sensitivity }), [selection, horizon, sensitivity]);
  const { data, error, loading, retry } = useApi("predictions", body);
  const forecast = data?.forecast;
  const anomalies = data?.anomalies;
  const historical = forecast?.historical?.slice(-28) ?? [];
  const last = historical.at(-1);
  const together = last ? [...historical.slice(0, -1), { ...last, predicted: last.actual }, ...forecast.future] : [];
  return <div className="stack">
    <div className="controls card"><label>Forecast length <select value={horizon} onChange={e => setHorizon(Number(e.target.value))}>{[1, 2, 4, 8, 12].map(n => <option key={n} value={n}>{n} {n === 1 ? "week" : "weeks"}</option>)}</select></label>
      <label>Anomaly sensitivity <select value={sensitivity} onChange={e => setSensitivity(Number(e.target.value))}>{[.01, .02, .05, .10].map(n => <option key={n} value={n}>{n * 100}% expected unusual</option>)}</select></label></div>
    <ErrorBox error={error} retry={retry} />{loading && <Loading />}
    {forecast?.message && <Card title="Sales forecast"><Empty>{forecast.message}</Empty></Card>}
    {forecast?.future && <>
      <Card title="Weekly sales forecast" detail={forecast.model + " · Last complete week " + forecast.last_date}>
        <div className="forecast-value"><strong>{number(forecast.forecast_total)}</strong><span>Total estimate · {forecast.future[0].date} through {forecast.future.at(-1).date}</span></div>
        <Trend rows={together} dataKey="date" series={[["actual", "Historical sales"], ["predicted", "Estimated sales"]]} />
      </Card>
      <Card title="Model comparison" detail={"Selected using rolling validation MAE. Test results use " + forecast.test_weeks + " later weeks, evaluated up to four weeks ahead."}>
        <Table rows={forecast.comparison} name="model comparison" />
      </Card>
      <Card title="Holdout performance" detail="Observed sales and estimates from the selected method on the test period">
        <Trend rows={forecast.evaluation} dataKey="date" series={[["actual", "Actual"], ["predicted", "Estimated"]]} />
      </Card>
      <Card title="Forecast dates" action={<button className="button" onClick={() => csv("weekly-forecast.csv", forecast.future)}><Download size={15} /> Export</button>}>
        <Table rows={forecast.future} name="forecast dates" />
      </Card>
    </>}
    {anomalies && <Card title="Unusual transactions" detail={anomalies.message ?? number(anomalies.count) + " flagged transactions · Isolation Forest · top 30 by score"}>
      {!anomalies.message && <p className="notice warning">Scores indicate unusual patterns. Review the source records before taking action.</p>}
      <Table rows={anomalies.items} name="unusual transactions" />
    </Card>}
  </div>;
}
