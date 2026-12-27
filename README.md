# DecisionIQ — AI Business Decision Assistant

DecisionIQ helps a retail analyst answer three practical questions: What changed, what might happen next, and what should I investigate? Upload a file or start with the included synthetic retail data. The active dataset drives every analysis page in the current tab.

![DecisionIQ's redesigned overview](docs/screenshots/overview.jpg)

## What is included

- **Overview and Analytics** show six KPIs, reporting filters, ranked products, regional analysis, searchable tables, and CSV exports.
- **Data Studio** previews CSV and Excel, maps columns, compares quality before and after cleaning, and activates the result.
- **Predictions** compares three weekly forecasting methods and shows Isolation Forest scores with business-friendly explanations.
- **AI Assistant** sends calculated evidence and permitted passages to Gemini. It shows a provider error when Gemini is unavailable. Calculated evidence is available as a separate action.
- **Knowledge Base** extracts and searches PDF, TXT and DOCX passages, with source names and passage or page numbers.
- **Decision Center** uses one LangGraph agent for downloadable Markdown decision reports and includes a deterministic what-if calculator.

## Stack and architecture

React, Vite, JavaScript, JSX, Tailwind CSS, Recharts and Lucide on the frontend. FastAPI, Pandas, NumPy, scikit-learn, Joblib, LangGraph, LangChain text splitting and the Gemini SDK on the backend. Both services are configured for Vercel.

```mermaid
flowchart LR
  UI["React workspace · tab memory"] --> API["FastAPI"]
  API --> A["Pandas analytics and scenarios"]
  API --> M["Forecast model comparison and Isolation Forest"]
  API --> R["LangChain chunks + sparse text vectors"]
  API --> G["Single LangGraph workflow"]
  G --> A
  G --> M
  G --> R
  API --> L["Gemini with calculated evidence and cited excerpts"]
  R --> L
```

There is no application database. Cleaned rows, uploaded document passages and chat context live in the current browser tab. Data is sent to FastAPI for processing and uploaded passages are sent to Gemini only when explicitly selected. Reloading or closing the tab clears the workspace.

## Forecast evaluation

The [five notebooks](notebooks/) use the bundled sample without changing the original values. Each model trains on prior weekly observations and uses rolling four-week validation to choose a model. The final 20 weeks are evaluated in later four-week blocks. At each forecast origin, only sales already observed are available. The baseline repeats the last observed weekly value.

| Model | Validation MAE | Holdout MAE | Holdout RMSE | Holdout R² |
| --- | ---: | ---: | ---: | ---: |
| Last-value baseline | 6,075.15 | 4,322.49 | 5,265.87 | -1.7691 |
| Linear regression | 4,760.11 | **2,312.82** | **2,885.47** | **0.1686** |
| Random forest | **4,752.85** | 2,586.03 | 3,757.07 | -0.4096 |

Random Forest was selected on validation. Linear Regression had the lowest holdout error. Choosing it after seeing that holdout would use the test set for model selection. The earlier release used a single longer recursive holdout forecast, so the reports are not directly comparable. [Evaluation data](docs/sample-model-evaluation.json) · [Predictions screenshot](docs/screenshots/forecast.jpg)

## Run on Windows

Install Python 3.14, Node.js 24, pnpm 11 and uv. From the repository root:

```powershell
.\scripts\dev.ps1 setup
.\scripts\dev.ps1 api
```

In a second terminal run `.\scripts\dev.ps1 web` and open [localhost:5173](http://127.0.0.1:5173/). The development proxy connects the frontend to FastAPI on port 8000. Run `.\scripts\dev.ps1 test` for Pytest, ESLint and the production build.

For Gemini, copy `backend/.env.example` to `backend/.env` and supply a server-only key from an eligible project. An existing Google project and a dedicated new project both returned access denials under the billing-off constraint. Local search and agent reports work without a Gemini key. Do not commit credentials.

To rerun the notebooks, install `backend/requirements-notebooks.txt`, register the `decisioniq` kernel with `python -m ipykernel install --user --name decisioniq`, and run `python scripts/run_notebooks.py`. The separate notebook requirements stay out of production. The notebooks write Joblib artifacts to the ignored `models/` directory.

## Deployment and limits

[Existing production site](https://decisioniq-sigma.vercel.app/) · [Deployment guide](docs/deployment.md) · [Test record](docs/testing.md) · [Interview notes](docs/interview.md)

The new version is validated on a preview branch before promotion. Uploads are limited to 2 MB and 10,000 sales rows, scanned PDFs need OCR, and a forecast needs at least 30 complete consecutive weeks. The sparse document vectors match terms and phrases, so paraphrases can miss. Anomaly flags are for review. Model performance on this synthetic sample does not establish performance on new retail data.
