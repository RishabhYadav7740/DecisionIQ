# DecisionIQ — AI Business Decision Assistant

DecisionIQ gives retail analysts one workspace to prepare transaction data, explain business performance, estimate sales and turn evidence into action plans. The demo uses a seeded synthetic retail dataset and runs without accounts or API keys.

## What you can do

- **Overview and analytics** — filter by date, product or category. Review revenue, operating expenses, profit, margin, distinct orders, growth, category mix, regional performance and inventory when fields are available. Export CSV results.
- **Data management** — preview CSV/XLSX, map business fields, review quality checks and approve deduplication or dropping rows with missing/invalid required fields. Download the cleaned dataset.
- **Predictive analytics** — compare Random Forest sales forecasts with a last-value baseline using MAE, RMSE and R². Investigate unusual transactions flagged by Isolation Forest.
- **AI assistant and knowledge base** — ask follow-up questions and retrieve cited business guidance. Private document search uses LangChain chunking, Gemini embeddings and Supabase pgvector.
- **Decision Center** — one LangGraph agent routes analysis, forecasting, anomaly detection, retrieval and report generation. Reports contain evidence, ranked actions and limitations, and can be saved or downloaded as Markdown.

## Screenshots

See [application screenshots](docs/screenshots/) and the [verification record](docs/testing.md).

## Stack and architecture

Next.js App Router, React, TypeScript, Tailwind CSS, shadcn/ui-style component source, Lucide and Recharts on the frontend. FastAPI, Pydantic, Pandas, NumPy, scikit-learn, Joblib and OpenPyXL on the backend. Supabase Auth and PostgreSQL/pgvector handle accounts and persistent data. Gemini Flash-Lite provides language generation. Gemini Embedding provides one vector space. LangChain handles chunking and LangGraph orchestrates the five tools.

```mermaid
flowchart LR
  Browser["Next.js dashboard"] --> API["FastAPI"]
  Browser --> Auth["Supabase Auth"]
  API --> Auth
  API --> Data["Pandas analytics"]
  API --> ML["Random Forest and Isolation Forest"]
  API --> Agent["LangGraph decision agent"]
  Agent --> Data
  Agent --> ML
  Agent --> RAG["LangChain retrieval"]
  RAG --> DB["Supabase PostgreSQL + pgvector"]
  API --> DB
  Agent --> Gemini["Gemini API"]
  RAG --> Gemini
```

| Path | Purpose |
| --- | --- |
| `frontend/` | App Router, authenticated workspace, demo and charts |
| `backend/app/` | API, data quality, analytics, ML, RAG and agent |
| `backend/tests/` | Pytest regression suite |
| `backend/datasets/`, `backend/sample_documents/` | Reproducible synthetic assets |
| `supabase/migrations/` | Schema, RLS and vector RPCs |
| `scripts/` | Windows commands and model reproducibility |
| `docs/` | Architecture, API, ML, testing and interview material |

## Run locally on Windows

Use Python 3.14, Node.js 24, Git, uv and pnpm 11. Project dependencies and caches stay under the project directory. On this machine, Windows Application Control blocked the venv launcher. The setup script uses installed Python with dependencies in `.runtime/python` on D.

```powershell
Set-Location D:\DecisionIQ
.\scripts\dev.ps1 setup
```

In separate PowerShell terminals:

```powershell
Set-Location D:\DecisionIQ
.\scripts\dev.ps1 api
```

```powershell
Set-Location D:\DecisionIQ
.\scripts\dev.ps1 web
```

Open [local landing page](http://127.0.0.1:3000/), [demo](http://127.0.0.1:3000/demo) or [API Swagger UI](http://127.0.0.1:8000/docs). Run `.\scripts\dev.ps1 test` for Pytest, frontend lint and type checking, and the production build. Stop any frontend development server before building to avoid competing writes to Next.js artifacts.

## Enable accounts, Gemini and pgvector

1. Create a Supabase project. Run [the migration](supabase/migrations/001_decisioniq.sql) in its SQL editor.
2. Enable email/password sign-in. Set the site URL and allow the local and deployed `/auth/callback` URLs. Add the same callback with `?flow=recovery` for password reset. Use the exact hostname opened by the browser.
3. Copy `backend/.env.example` to `backend/.env`. Set `SUPABASE_URL`, `SUPABASE_PUBLIC_KEY` and `GEMINI_API_KEY`. Obtain the Gemini key in Google AI Studio and keep it server-side.
4. Copy `frontend/.env.example` to `frontend/.env.local`. Set the Supabase URL, its publishable key and the backend URL. Restart both services.
5. Test with two separate accounts and verify that records created by one are invisible to the other. See [the cloud verification checklist](docs/deployment.md).

The backend uses the Supabase Data API with each user's token and relies on Row Level Security. A database password, service-role key and direct PostgreSQL connection are unnecessary for this design. [Supabase SSR setup](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs&queryGroups=framework) · [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Gemini models](https://aistudio.google.com/docs/models)

## Sample data and model evaluation

The dataset contains 4,380 generated transactions dated January 2024 through December 2025. It simulates seasonal sales, price differences, operating expenses, product mix and unusually large orders. The synthetic policies are included for cited demo answers.

Weekly forecasts use lag and rolling features from earlier weeks and calendar seasonality features. The evaluation uses a chronological holdout with recursive predictions and compares against a constant last-observed-week baseline. See the [recorded model evaluation](docs/sample-model-evaluation.json) and [ML methodology](docs/technical.md#machine-learning). To regenerate models locally, set `PYTHONPATH` to the project-only dependency directory and run `python scripts/train_sample.py`.

## Deployment and portfolio

- [GitHub repository](https://github.com/RishabhYadav7740/DecisionIQ)
- [Live DecisionIQ demo on Vercel Hobby](https://decisioniq-sigma.vercel.app/demo)
- [Live FastAPI documentation](https://decisioniq-sigma.vercel.app/docs)
- [Deployment and verification guide](docs/deployment.md)
- [30 technical interview questions and resume summary](docs/interview.md)
- [Project progress](PROGRESS.md)

## Limitations and future work

Demo document retrieval uses keyword matching and the assistant uses deterministic dataset evidence. Private semantic retrieval and Gemini generation require their configured services. Forecasts need at least 30 consecutive complete weekly observations. Anomaly scores flag unusual observations for review. Revenue and expenses use the dataset's currency. The data shows associations and cannot establish causation. PDFs require extractable text. The hosted demo uses Vercel Hobby for both services. The repository includes an alternative Render configuration. Future improvements include rolling-origin cross-validation, prediction intervals, dimension-aware expense types and OCR for supported documents.
