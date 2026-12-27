# Upgrade verification

## Local checks

- The production frontend build and ESLint passed on the JavaScript/Vite application.
- API checks cover sample calculations, uploaded data and filters, CSV and Excel parsing, negative values, insufficient history, temporal leakage, outlier scoring, document scoping, report tool selection and what-if calculations.
- The five notebook cell sets ran against the bundled dataset and wrote metrics, figures, and the sample Joblib artifacts. Windows Application Control blocked a native dependency of the local Jupyter runner, so these cells were executed through Python. The branch CI also includes a native Jupyter execution job.
- Browser checks covered the landing page and all seven workspace pages, uploading a CSV, activating cleaned data, regional filters, short-history forecasting, searchable passages, uploaded document removal, calculated evidence, reports, what-if calculations, and mobile layout.
- The approved new Google Cloud project was labeled “Free tier unavailable” after provisioning, and a real API request was denied. The browser displayed the provider error. No billing was enabled.

Production promotion is gated on the completed preview and a working Gemini project. The previous production release continues serving the public URL.
