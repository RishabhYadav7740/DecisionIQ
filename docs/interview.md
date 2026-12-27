# Interview preparation

**Resume description.** Built a no-login retail decision-support application with React, Vite and FastAPI. Developed an active-dataset pipeline, leakage-aware forecasting and Isolation Forest evaluation, cited text retrieval, a bounded LangGraph reporting agent, and a Gemini integration with explicit provider error handling.

1. **What problem does it solve?** It turns retail transaction files into readable KPIs, forecasts and decisions supported by data.
2. **Why separate frontend and backend?** React handles the interface while Python handles data processing, models and server-only credentials.
3. **Why Vite?** It provides a small JavaScript build configuration and fast development startup.
4. **How do all pages use the same data?** The browser holds one active dataset and passes its selected rows and filters to FastAPI.
5. **What fields are required?** A valid date and numerical revenue.
6. **How are returns treated?** Negative values are retained; a refund can be valid.
7. **What does Data Studio clean?** It normalizes mapped fields and can remove exact duplicates or invalid required rows after approval.
8. **How is net profit calculated?** The mapped profit value is preferred; otherwise revenue minus cost and operating expenses.
9. **Which models were compared?** Last-value baseline, Linear Regression and Random Forest.
10. **How did you prevent leakage?** Features use earlier weeks, validation precedes test, and each block is predicted recursively.
11. **Why keep a baseline?** It gives a simple threshold that the more complex models should beat.
12. **Why select Random Forest when Linear Regression tested better?** Random Forest narrowly won the predefined validation metric. The holdout is reported independently.
13. **What are MAE and RMSE?** Both quantify error in the target's units; RMSE penalizes larger errors more strongly.
14. **What if the dataset is too short?** The app explains the 30-complete-week threshold instead of returning fabricated predictions.
15. **How do anomalies work?** Isolation Forest scores unusual feature combinations and includes a value to review against the median.
16. **How does knowledge search work?** LangChain splits documents, a hashing vectorizer embeds passages, and cosine similarity ranks matches.
17. **How is Gemini grounded?** FastAPI supplies actual aggregates and permitted passages. The UI explicitly reports a provider failure if the model cannot respond.
18. **What makes the report agentic?** A LangGraph plan selects relevant analysis tools and assembles their results into a report.
19. **Is What-if Analysis another forecast model?** It is a fixed scenario formula. Costs move with sales and expenses change independently.
20. **How does it run on Vercel?** Vercel routes shared-origin API calls to FastAPI and other routes to Vite. Uploaded data is session-scoped.
