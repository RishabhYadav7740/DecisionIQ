# DecisionIQ V2 progress

- Preserved the prior deployment on the main branch. The redesign uses `decisioniq-v2`.
- Migrated the frontend to Vite, React and JavaScript/JSX; retired legacy auth and storage dependencies.
- Completed seven dashboard pages, active dataset propagation, model comparison, text retrieval, single-agent reporting and what-if analysis.
- Tested five notebooks and saved generated model artifacts locally.
- Verified the redesigned flows locally. See [testing notes](docs/testing.md).
- Gemini billing remains off. Both the previous and newly approved projects denied free API generation, so the app displays the provider error and offers a separate calculated-evidence view.
