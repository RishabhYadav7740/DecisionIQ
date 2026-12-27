import re
from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from . import ai
from .analytics import summarize
from .ml import anomalies, run_forecast
from .rag import retrieve


class State(TypedDict, total=False):
    frame: object
    user: object
    question: str
    history: list
    report: bool
    plan: list[str]
    metrics: dict
    forecast: dict
    anomalies: dict
    citations: list
    markdown: str
    generated: bool


def route(state):
    text = state["question"].lower()
    if re.search(r"\b(it|that|those|its|them|there|this|other|next|second|more)\b", text):
        text += " " + " ".join(item["content"].lower() for item in state.get("history", []) if item["role"] == "user")[-900:]
    patterns = {"forecast": r"forecast|predict|next (month|week)|future|outlook",
                "anomalies": r"anomal|unusual|risks?|outlier",
                "knowledge": r"polic|guidelin|playbook|documents?|inventory|stock|returns?|refund|recommend|improve"}
    plan = [name for name, pattern in patterns.items() if state["report"] or re.search(pattern, text)]
    return {"plan": [*plan, "compose"]}


def analysis_tool(state):
    return {"metrics": summarize(state["frame"])}


def forecast_tool(state):
    return {"forecast": run_forecast(state["frame"])}


def anomaly_tool(state):
    return {"anomalies": anomalies(state["frame"])}


def knowledge_tool(state):
    query = "profitability inventory forecasting unusual transactions business review" if state["report"] else state["question"]
    if not state["report"] and len(query.split()) < 7:
        follow_up = next((m["content"] for m in reversed(state.get("history", [])) if m["role"] == "user"), "")
        query = f"{follow_up[:400]} {query}"
    return {"citations": retrieve(query, state.get("user"))}


def compose(state):
    metrics = state["metrics"]
    totals = metrics["totals"]
    fields = {"revenue": "Revenue", "expenses": "Operating expenses", "cost": "Cost of goods",
              "profit": "Net profit", "margin": "Profit margin", "orders": "Distinct orders",
              "growth": "Latest month-over-month revenue change"}
    rows = []
    for field, label in fields.items():
        if field in totals:
            number = totals[field]
            value = f"{number:,.0f}" if field == "orders" else f"{number:,.2f}{'%' if field in ('growth', 'margin') else ''}"
            rows.append(f"- **{label}** · {value}")
    findings = []
    products = metrics["groups"].get("product", [])
    if products:
        name = escape_label(products[0]["product"])
        findings.append(f"- **Highest revenue product** · {name} ({products[0]['revenue']:,.2f}).")
        if len(products) > 1 and len(products) < 100:
            name = escape_label(products[-1]["product"])
            findings.append(f"- **Lowest revenue product** · {name} ({products[-1]['revenue']:,.2f}). Consider volume, margin and availability before intervening.")
    question = state["question"].lower()
    if state["report"] or any(word in question for word in ("profit", "expense", "performance", "cost")):
        monthly = metrics["monthly"]
        if len(monthly) >= 2:
            before, last = monthly[-2:]
            for field, label in (("profit", "Net profit"), ("expenses", "Operating expenses")):
                if before.get(field) is not None and last.get(field) is not None:
                    findings.append(
                        f"- **{label}** · {before[field]:,.2f} in {before['month']} and "
                        f"{last[field]:,.2f} in {last['month']} (change {last[field] - before[field]:+,.2f})."
                    )
        categories = [item for item in metrics["groups"].get("category", []) if item.get("expenses") is not None]
        if categories:
            expense_category = max(categories, key=lambda item: item["expenses"])
            name = escape_label(expense_category["category"])
            findings.append(f"- **Highest recorded operating expenses by category** · {name} ({expense_category['expenses']:,.2f}).")
    risk = state.get("anomalies", {})
    if risk.get("count") is not None:
        findings.append(f"- **Unusual rows** · {risk['count']:,}. Review source records before escalation.")
    elif risk.get("message"):
        findings.append("- " + risk["message"])
    outlook = state.get("forecast", {})
    if outlook.get("future"):
        findings.append(f"- **Four-week sales estimate** · {outlook['forecast_total']:,.2f}. "
                        f"Holdout MAE {outlook['metrics']['mae']:,.2f}; last-value baseline MAE {outlook['baseline']['mae']:,.2f}.")
        if outlook["metrics"]["mae"] > outlook["baseline"]["mae"]:
            findings.append("- The last-value baseline had lower holdout MAE. Include that baseline in planning discussions.")
    elif outlook.get("message"):
        findings.append("- " + outlook["message"])
    citations = state.get("citations", [])
    narration = state.get("user") and ai.interpretation(state["question"], {"totals": totals, "findings": findings},
                                  state.get("history", []), citations)
    generated = bool(narration)
    if state["report"]:
        actions = []
        if risk.get("count"):
            actions.append("- **High · Validate unusual records.** Reconcile flagged rows against invoices and returns. This can improve confidence in reporting.")
        if "profit" in totals:
            actions.append("- **Medium · Review product profitability.** Compare volume, discounts, cost and expenses before changing pricing. This can identify areas for further investigation.")
        if outlook.get("future"):
            actions.append("- **Medium · Review replenishment scenarios.** Compare the forecast with historical error and known promotions before using it to plan stock.")
        actions.append("- **Routine · Track results.** Assign an owner and measure outcomes after each approved change.")
        sections = ["# Business decision report", "## Executive summary",
                    narration or f"The selected scope contains {metrics['rows']:,} transaction rows. Review the evidence below before committing to operational changes.",
                    "## Business performance", "\n".join(rows) or "No valid metrics in the selected scope.",
                    "## Findings, risks and opportunities", "\n".join(findings) or "No supported findings in the selected scope.",
                    "## Recommended actions", "\n".join(actions),
                    "## Limitations", "Amounts use the source dataset's currency. Incomplete inputs can limit profit and expense coverage. Forecasts are estimates and unusual rows require human review. Observed associations do not establish causation."]
    else:
        if not narration:
            if citations:
                narration = "Relevant excerpts are available in the sources below."
            elif "knowledge" in state["plan"]:
                narration = "No matching guidance was found in the knowledge base. Use the available dataset evidence below."
            elif rows:
                narration = "Here is the evidence available for the selected dataset."
            else:
                narration = "The selected filters leave no observations to analyze."
        sections = [narration, "\n".join(findings), "### Dataset evidence\n" + "\n".join(rows) if rows else ""]
    return {"markdown": "\n\n".join(filter(None, sections)), "generated": generated}


def escape_label(text):
    return re.sub(r"([\\`*_{}\[\]()<>#+.!|])", r"\\\1", str(text)).replace("\n", " ")


nodes = {"analysis": analysis_tool, "forecast": forecast_tool, "anomalies": anomaly_tool,
         "knowledge": knowledge_tool, "compose": compose}
flow = StateGraph(State)
flow.add_node("route", route)
for node, tool in nodes.items():
    flow.add_node(node, tool)
flow.add_edge(START, "route")
flow.add_edge("route", "analysis")


def next_after(name):
    def choose(state):
        plan = ["analysis", *state["plan"]]
        return plan[plan.index(name) + 1]
    return choose


for index, node in enumerate(nodes):
    if node == "compose":
        flow.add_edge(node, END)
    else:
        flow.add_conditional_edges(node, next_after(node), list(nodes)[index + 1:])

graph = flow.compile()
