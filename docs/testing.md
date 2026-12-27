# Testing record

## Local API and modeling

The backend Pytest suite passed 16 tests. It covered required-column mapping, rejection of unsupported or malformed uploads, Excel parsing, duplicate approval, invalid-row approval, retention of negative revenue, filtered KPI calculations, missing optional metrics, chronology and holdout leakage, anomaly scores, TXT and DOCX extraction, cited retrieval, graph statuses, follow-up context, anonymous rejection, Swagger and CORS.

### Synthetic forecast holdout

The sample evaluation uses 84 weeks before a 20-week chronological holdout. Lag creation consumes the first eight training weeks. Values use the synthetic dataset's currency.

| Metric | Random Forest | Last-value baseline |
| --- | ---: | ---: |
| MAE | 4,729.93 | 2,457.75 |
| RMSE | 5,488.52 | 3,164.58 |
| R² | -2.0082 | -0.0001 |

The baseline performed better on this holdout. Use the forecast to demonstrate the pipeline and interpret the business data with that comparison in mind. The Isolation Forest flagged 88 of 4,380 transactions at the configured threshold. Labels for fraud or business errors were not supplied.

## Frontend checks

ESLint, TypeScript checking and the Next.js production build passed locally and in [GitHub Actions](https://github.com/RishabhYadav7740/DecisionIQ/actions/runs/52075343701).

## Browser checks

- Viewed the landing page, login, registration, password reset and password update routes.
- Inspected all eight demo dashboard sections at desktop size and confirmed a mobile view without horizontal overflow.
- Changed the category filter from all categories to Outdoor and verified that displayed revenue changed from 1,972,316.05 to 451,165.35.
- Verified sidebar collapse, mobile menu navigation, dark and light theme switching.
- Uploaded the bundled CSV, reviewed the suggested mapping and quality checks, then verified the cleaned CSV downloaded.
- Ran a cited assistant question and a follow-up, searched sample knowledge, generated a decision report and verified its Markdown download.
- Captured [application screenshots](screenshots/).

## Cloud verification

The free Supabase project accepted the schema and the [rollback-only two-user test](../supabase/tests/rls.sql). The owning identity retrieved its vector, the second identity saw none of the private records, and the document delete cascaded to its chunk. Supabase Auth health returned HTTP 200. An anonymous dataset request returned HTTP 401.

The dedicated Gemini key returned HTTP 403 for both generation and embeddings. AI Studio showed “Free tier unavailable” for the selected project. No billing was enabled. The demo was verified with deterministic evidence and local sample search. Registration and password recovery email delivery and Gemini-powered document indexing remain pending. Follow the [cloud verification checklist](deployment.md).

## Vercel Hobby production verification

The [production demo](https://decisioniq-sigma.vercel.app/demo) rendered KPIs, forecasts and anomaly results for 4,380 synthetic rows. The Decision Center generated a cited report in the browser and its Markdown download completed. An anonymous visit to the protected workspace redirected to login. The API health route and OpenAPI schema loaded, and the private datasets endpoint returned HTTP 401 without a session. Production login and recovery callback URLs were added to Supabase and the four loopback entries were retained.
