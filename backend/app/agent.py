from typing import TypedDict
from langgraph.graph import END, START, StateGraph

from .analytics import summarize
from .ml import anomalies, run_forecast
from .rag import retrieve


class State(TypedDict, total=False):
    frame: object
    task: str
    documents: list
    include_samples: bool
    plan: list
    metrics: dict
    forecast: dict
    anomalies: dict
    sources: list
    report: str


def plan(state):
    text = state["task"].lower()
    broad = not any(word in text for word in ("forecast", "anomal", "document", "policy", "profit", "expense"))
    tools = ["analytics"]
    if broad or "forecast" in text:
        tools.append("forecast")
    if broad or "anomal" in text:
        tools.append("anomalies")
    if broad or any(word in text for word in ("document", "policy", "inventory")):
        tools.append("knowledge")
    return {"plan": [*tools, "report"]}


def report(state):
    totals = state["metrics"]["totals"]
    findings = [f"- **{key.replace('_', ' ').capitalize()}**: {value:,.2f}{'%' if key in ('growth', 'margin') else ''}"
                for key, value in totals.items()]
    risks, actions = [], []
    categories = state["metrics"]["groups"].get("category", [])
    if categories:
        leader = categories[0]
        actions.append(f"- Review stock availability for the top category, **{leader['category']}**, "
                       f"which generated {leader['revenue']:,.2f} in revenue.")
    anomaly = state.get("anomalies", {})
    if anomaly.get("count") is not None:
        risks.append(f"- {anomaly['count']} transactions were flagged by Isolation Forest for human review.")
        actions.append("- Check the flagged records for data entry errors, returns or legitimate large orders.")
    prediction = state.get("forecast", {})
    if prediction.get("future"):
        findings.append(f"- **Next four week estimate**: {prediction['forecast_total']:,.2f} using {prediction['model']}.")
    elif prediction.get("message"):
        risks.append("- " + prediction["message"])
    if not actions:
        actions.append("- Review the revenue and expense trend before changing operating plans.")
    sources = state.get("sources", [])
    sections = [
        ("Executive summary", f"Analyzed {state['metrics']['rows']:,} transactions within the selected scope."),
        ("Supporting evidence", "\n".join(findings) or "No matching data."),
        ("Risks", "\n".join(risks) or "Review the available data before committing resources."),
        ("Opportunities and recommended actions", "\n".join(actions)),
        ("Limitations", "Estimates depend on the available history. Unusual transactions require investigation and do not establish fraud."),
    ]
    if sources:
        sections.append(("Supporting documents", "\n".join(f"- {source['name']}, passage {source['position']}" for source in sources)))
    return {"report": "# Business decision report\n\n" + "\n\n".join(f"## {title}\n\n{body}" for title, body in sections)}


TOOLS = {
    "analytics": lambda state: {"metrics": summarize(state["frame"])},
    "forecast": lambda state: {"forecast": run_forecast(state["frame"])},
    "anomalies": lambda state: {"anomalies": anomalies(state["frame"])},
    "knowledge": lambda state: {"sources": retrieve(state["task"], state["documents"], state["include_samples"])},
    "report": report,
}
ORDER = list(TOOLS)
flow = StateGraph(State)
flow.add_node("plan", plan)
flow.add_edge(START, "plan")
flow.add_edge("plan", "analytics")


def next_tool(current):
    def choose(state):
        return state["plan"][state["plan"].index(current) + 1]
    return choose


for i, (name, tool) in enumerate(TOOLS.items()):
    flow.add_node(name, tool)
    if name == "report":
        flow.add_edge(name, END)
    else:
        flow.add_conditional_edges(name, next_tool(name), ORDER[i+1:])
graph = flow.compile()

STATUS = {"analytics": "Analyzed transactions", "forecast": "Checked the sales forecast",
          "anomalies": "Reviewed unusual transactions", "knowledge": "Searched supporting documents",
          "report": "Generated the report"}


def run(frame, task, documents, include_samples):
    result, steps = {}, []
    for update in graph.stream({"frame": frame, "task": task, "documents": documents,
                                "include_samples": include_samples}, {"recursion_limit": 8}, stream_mode="updates"):
        for node, values in update.items():
            if node in STATUS:
                steps.append(STATUS[node])
                result.update(values)
    return {"markdown": result["report"], "sources": result.get("sources", []), "steps": steps}
