# Free-tier deployment

## GitHub

Verify the staged tree contains only source, synthetic samples, documentation and configuration templates. Use [GitHub's official authentication guide](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/about-authentication-to-github). After authorizing GitHub, create a new empty repository named DecisionIQ and push the local main branch. Check whether that repository already exists before creating the remote. Use a public repository for the portfolio only if it contains no sensitive material.

## Supabase

Create one free Supabase project and apply the migration in `supabase/migrations/001_decisioniq.sql`. Copy the project URL and publishable key. Configure email/password authentication and callback allowlists using the exact local and production URLs. Where public sign-ups require deliverable confirmation email, configure SMTP in Supabase according to your chosen plan and provider. [Supabase pricing](https://supabase.com/pricing) · [Auth redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)

## Render

Create a Blueprint connected to the new repository and use `render.yaml`. It declares one free Python web service and no other resources. Set the secrets in the Render dashboard. Set `FRONTEND_URL` to the exact Vercel site origin. The backend listens on Render's injected port. The health route is `/health`. Render's free services can spin down on idle. The first request may wait for startup, and the app displays a retryable error when the API is unreachable. [Render FastAPI guide](https://render.com/docs/deploy-fastapi) · [Render free-tier limits](https://render.com/docs/free)

## Vercel

Import the GitHub repo, choose Next.js and set the root directory to `frontend`. Select Node.js 24. Set `NEXT_PUBLIC_API_URL` to the HTTPS Render URL and supply the two public Supabase environment variables. Build and deploy the production target. Vercel embeds public variables at build time, so redeploy after changes. Git integration enables deploys from future pushes. [Vercel plans](https://vercel.com/docs/plans) · [Deploy from GitHub](https://vercel.com/docs/git/vercel-for-github)

## Verify cloud services

- Load the public landing page and demo, and confirm browser requests go to the Render HTTPS service. Test CORS from the deployed domain.
- Register two disposable test users and verify confirmation, login, logout, password reset and protected routes.
- With the first user, upload synthetic data and one document. Confirm semantic search returns sources and generate and download a report.
- Sign in with the second user. Check the first user’s dataset, document, report and conversation are absent. Repeat for known resource identifiers via the API to verify access is denied.
- Delete the first user's document and confirm its excerpts no longer appear in search.
- Verify Gemini requests through server-side metrics and application results. Check that fallback results still work when the provider is unavailable.
- Record repository and deployed URLs in the README after verification.
