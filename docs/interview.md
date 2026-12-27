# DecisionIQ interview preparation

## Resume description

Built DecisionIQ, a full-stack retail decision-support workspace using Next.js and FastAPI. Integrated a leakage-aware Random Forest forecast, Isolation Forest anomaly detection, Supabase Auth and pgvector, Gemini-assisted analysis and one LangGraph agent that generates cited action plans.

## Short interview explanation

A retail manager starts by uploading a file and mapping its columns. FastAPI validates and standardizes the rows, then Pandas computes performance metrics. The forecasting model learns from earlier weekly observations and is evaluated on later weeks. A single LangGraph workflow combines those results with unusual transactions and relevant documents to recommend actions. Supabase Auth and row-level policies keep users' records separate.

## Questions and answers

1. **What problem does DecisionIQ solve?** It helps retail teams connect historical performance, near-term forecasts, business guidance and follow-up actions.
2. **Why split Next.js and FastAPI?** Next.js handles the browser and session UX, while Python hosts mature data and machine learning libraries.
3. **What is the App Router used for?** It organizes the landing page, auth routes, demo routes and private workspace into Next.js route segments.
4. **Which UI tools are used?** Recharts handles data visualization, Lucide supplies icons, and Tailwind and local shadcn-style component source support the interface.
5. **How are uploads validated?** The API limits file size and format, validates the table structure, caps data rows/columns and checks field types.
6. **Why allow column mapping?** Different retailers may label equivalent fields differently. Mapping translates source names into one consistent schema.
7. **How are negative values handled?** Suspicious values are counted and retained, because valid returns can reduce sales totals.
8. **Why require cleaning approval?** A duplicate-looking row or invalid value may have a legitimate explanation. The analyst chooses whether to drop rows.
9. **How do you count orders?** Count distinct non-null order identifiers in the selected scope.
10. **How is profit margin calculated?** Divide available profit by revenue for the rows contributing that profit, then multiply by one hundred.
11. **Which forecast model is used?** Random Forest Regressor with past weekly sales and calendar features.
12. **What are the lag features?** Sales observed one, two, four and eight weeks earlier.
13. **How do you prevent leakage?** Use prior observations for rolling features and exclude the holdout from training; recursively estimate across the holdout.
14. **Why avoid shuffled splitting?** A shuffled split would let future patterns inform evaluation of earlier dates.
15. **What is the baseline?** Repeat the last observed training week throughout the evaluation horizon.
16. **What does MAE measure?** The mean absolute distance between actual and estimated sales.
17. **What does RMSE measure?** The square root of mean squared error. Larger errors affect it more strongly.
18. **Can R² be negative?** Yes. A negative value means performance is below the constant holdout-mean reference underlying R².
19. **What happens with limited sales history?** Forecasting returns an explanation when there are fewer than thirty consecutive complete weeks.
20. **How does Isolation Forest work?** It flags observations which random partition trees tend to isolate more readily.
21. **Does an anomaly mean fraud?** The score identifies an unusual pattern for analyst review. Fraud requires independent evidence.
22. **What is RAG?** Retrieve relevant knowledge excerpts and supply them with the question to ground generated answers.
23. **Why chunk documents?** Smaller excerpts give retrieval a more precise unit and let the answer cite a page or section.
24. **How does vector search work?** Embed text and queries in the same vector space, then sort owned excerpts by cosine distance in pgvector.
25. **What happens when a document is deleted?** Postgres cascades the delete to the associated vector rows.
26. **How do you handle prompt injection in documents?** Treat their contents as data, constrain the system prompt, and keep tool execution under deterministic application routing.
27. **How are numeric answers grounded?** Pandas and scikit-learn compute values before generation. The server renders those values and filters out digit-bearing generated prose.
28. **Why use one LangGraph agent?** The business task fits a small state graph with one planner and bounded analytics tools.
29. **What protects private data?** FastAPI verifies the user's Supabase session and sends that same token downstream. RLS scopes records and vector retrieval.
30. **What would you add next?** Rolling-origin evaluation, prediction intervals and more detailed attribution of costs across products and categories.
