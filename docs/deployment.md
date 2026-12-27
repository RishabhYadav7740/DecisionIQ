# Free-tier deployment

## GitHub

Verify the staged tree contains only source, synthetic samples, documentation and configuration templates. Use [GitHub's official authentication guide](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/about-authentication-to-github). After authorizing GitHub, create a new empty repository named DecisionIQ and push the local main branch. Check whether that repository already exists before creating the remote. Use a public repository for the portfolio only if it contains no sensitive material.

## Supabase

Create one free Supabase project and apply the migration in `supabase/migrations/001_decisioniq.sql`. Copy the project URL and publishable key. Configure email/password authentication and callback allowlists using the exact local and production URLs. Where public sign-ups require deliverable confirmation email, configure SMTP in Supabase according to your chosen plan and provider. [Supabase pricing](https://supabase.com/pricing) · [Auth redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)

## Render alternative

Create a Blueprint connected to the new repository and use `render.yaml`. It declares one free Python web service and no other resources. Set the secrets in the Render dashboard. Set `FRONTEND_URL` to the exact Vercel site origin. The backend listens on Render's injected port. The health route is `/health`. Render's free services can spin down on idle. The first request may wait for startup, and the app displays a retryable error when the API is unreachable. [Render FastAPI guide](https://render.com/docs/deploy-fastapi) · [Render free-tier limits](https://render.com/docs/free)

## Vercel

The production project runs the Next.js frontend and FastAPI backend together on Vercel Hobby. Import the GitHub repository from the repository root. Vercel reads `vercel.json` and routes `/api/*`, health, and API documentation requests to FastAPI. Set `NEXT_PUBLIC_API_URL=/` to use the same domain, and configure the public Supabase URL and publishable key for both services. The frontend uses the `NEXT_PUBLIC_SUPABASE_*` variables. FastAPI uses `SUPABASE_URL` and `SUPABASE_PUBLIC_KEY`. Redeploy after changing public environment variables so Vercel includes them in the frontend build. Future pushes to main trigger production deployments. [Vercel Services](https://vercel.com/docs/services) · [Deploy from GitHub](https://vercel.com/docs/git/vercel-for-github)

## Verify cloud services

- Load the public landing page and demo, and confirm that same-origin requests reach the deployed FastAPI service.
- Register two disposable test users and verify confirmation, login, logout, password reset and protected routes.
- With the first user, upload synthetic data and one document. Confirm semantic search returns sources and generate and download a report.
- Sign in with the second user. Check the first user’s dataset, document, report and conversation are absent. Repeat for known resource identifiers via the API to verify access is denied.
- Delete the first user's document and confirm its excerpts no longer appear in search.
- Verify Gemini requests through server-side metrics and application results. Check that fallback results still work when the provider is unavailable.
- Record repository and deployed URLs in the README after verification.
