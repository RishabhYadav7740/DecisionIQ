# Deploy on Vercel

Import the GitHub repository as a Services project on Vercel Hobby. The root `vercel.json` routes `/api/*`, health and API docs to FastAPI; the Vite SPA handles the other paths. The Python runtime uses the service's `.python-version`. Production installs `backend/requirements.txt`; notebook dependencies are installed separately.

The browser calls the same origin by default. For an independent local API set `VITE_API_URL` in the frontend and `FRONTEND_URL` for the backend. Set `GEMINI_API_KEY` as a sensitive backend environment variable only after testing an eligible Gemini project. Billing is outside this deployment.

Push a branch to build a Vercel preview. Confirm all seven routes, `/health`, analytics, forecasts, file upload, evidence, document retrieval and scenarios. Verify Gemini with a real request before promoting. Use GitHub's main branch for automatic production deploys after that gate is satisfied.

Retail rows and document passages are tab-scoped. Serverless instances do not serve as persistent storage. Uploads are capped at 2 MB. Analytics requests are capped at 3.5 MB against Vercel's function payload ceiling. Document extraction limits PDF pages and chunk counts. [Vercel Services](https://vercel.com/docs/services) · [Function limits](https://vercel.com/docs/functions/limitations)
