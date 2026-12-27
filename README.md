# DecisionIQ Sales Dashboard

A beginner-friendly retail analytics project built with Next.js and FastAPI. [Open the live dashboard](https://decisioniq-sigma.vercel.app/demo) or [view the API documentation](https://decisioniq-sigma.vercel.app/docs).

## What to try

1. **Overview** shows revenue, expenses, profit, orders, and a sales estimate for the sample shop.
2. **Charts** lets you filter the sample by dates, category, or product and export monthly results.
3. **Data** lets you preview a CSV or Excel file, map its fields, and download a cleaned copy. The dashboard uses the included sample, and uploaded files are processed for the download.
4. **Forecast** compares estimated weekly sales with historical sales and a simple baseline. It also highlights unusual transactions in the sample.

## How it works

The sample contains 4,380 synthetic retail transactions. FastAPI reads the sample with Pandas, calculates totals for the selected filters, and returns JSON. The frontend renders the results with Recharts. The forecast uses a Random Forest fitted to historical weeks and compares it against a last-value baseline. The [recorded evaluation](docs/sample-model-evaluation.json) shows how the two performed on held-out weeks.

## Run locally on Windows

Install Python 3.14, Node.js 24, uv, and pnpm. From the repository root, run:

```powershell
.\scripts\dev.ps1 setup
```

Then start one command per terminal:

```powershell
.\scripts\dev.ps1 api
.\scripts\dev.ps1 web
```

Open [the local dashboard](http://127.0.0.1:3000/demo). To run backend tests, frontend lint and type checks, and a production build, use `.\scripts\dev.ps1 test`.

## Deployment

The public dashboard and its API run together on Vercel Hobby. Automated builds are triggered from GitHub. [Deployment guide](docs/deployment.md) · [Progress](PROGRESS.md)
