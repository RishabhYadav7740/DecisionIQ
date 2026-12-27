# Technical guide

## Project explanation

DecisionIQ turns a retail transaction spreadsheet into a reviewable decision brief. It standardizes the input first, keeping a record of missing data, suspicious negatives and approved cleaning. The dashboard combines descriptive analytics and machine learning. The assistant and agent combine verified aggregates and selected document excerpts. A decision owner reviews the recommendations.

## System and database

Next.js handles routes, Supabase session cookies and visualizations. FastAPI verifies the request token with Supabase Auth. It sends the user token to the Supabase Data API and uses Postgres RLS for every private operation.

| Table | Main columns and relationships |
| --- | --- |
| diq_datasets | Owner, name, standardized rows as JSONB, quality counts and creation date |
| diq_documents | Owner, title, chunk count and creation date |
| diq_chunks | Document ID and owner composite foreign key, source position and page, text, 768-dimensional vector |
| diq_conversations | Owner, title and bounded message list |
| diq_reports | Owner, title, Markdown and creation date |

Each owner references Supabase Auth. Document deletion cascades to chunks. The ingestion RPC inserts metadata and vectors in one transaction. The match function uses cosine similarity and the caller's access rights. Exact vector search is appropriate for this project's limited document sizes. See [Supabase vector functions](https://supabase.com/docs/guides/ai/vector-columns?database-method=dashboard&queryGroups=database-method).

## REST API

Open Swagger at the backend's `/docs`. Private routes require a Supabase access token.

| Method and path | Behavior |
| --- | --- |
| GET /health | Process health and demo configuration |
| POST /api/preview | Multipart CSV/XLSX preview and suggested mapping |
| POST /api/demo/clean | Demo cleaning and downloadable CSV |
| GET /api/demo/{overview,forecast,anomalies,data,documents} | Credential-free sample read paths |
| POST /api/demo/{agent,search} | Sample agent and document retrieval |
| GET, POST /api/datasets | List datasets or save a validated upload |
| DELETE /api/datasets/{id} | Delete an owned dataset |
| GET /api/datasets/{id}/{overview,forecast,anomalies,data} | Filtered analysis or cleaned CSV |
| POST /api/datasets/{id}/agent | Stream workflow statuses and final answer as NDJSON |
| GET, POST /api/documents | List or index a document |
| DELETE /api/documents/{id} | Delete a document and its vectors |
| POST /api/search | Search the caller's vector index |
| GET, POST /api/{conversations,reports} | List and save workspace records |
| GET, DELETE /api/{conversations,reports}/{id} | Open or delete an owned record |
| PUT /api/conversations/{id} | Replace the bounded messages in an owned conversation |

Analytics endpoints accept optional inclusive date bounds and product/category filters. Forecast horizon accepts 1–12 weeks. Uploads accept up to 4 MB, up to 10,000 dataset rows and up to 40 columns. Rate limits are per IP within the backend process. Database and model credentials are read from environment variables, and backend failure logging excludes request bodies and user content.

## Machine learning

Random Forest aggregates transaction revenue into complete Sunday-ending weekly periods. The model uses lag values at 1, 2, 4 and 8 weeks, four- and eight-week rolling means, a four-week standard deviation, and sine/cosine calendar terms. Missing weeks split the time series. For evaluation, the final portion is a chronological holdout. Recursive predictions feed model outputs into later lags exactly as in future forecasting. The baseline holds the final pre-holdout actual value constant. Afterwards the forecast estimator refits on all usable weeks. Optional Joblib artifacts contain the estimator and its input metadata and stay local. Load only trusted artifacts.

Isolation Forest operates on the filtered transaction rows. It uses varying values from revenue, expenses, profit, cost and quantity where available. Median imputation covers missing optional values. The configured 2% contamination is an investigation threshold. The score reports distance relative to that threshold. It does not indicate probability or confidence of fraud. No fraud labels are present in the synthetic data.

Metrics are computed in the source currency. Expense analysis uses only explicitly mapped operating expenses. Net profit uses explicit profit, or derives profit when both cost and expenses are available. Profit margin uses revenue on rows with available profit. Monthly growth requires consecutive month buckets and a positive prior month. Date filters can create partial boundary months, so treat growth as a comparison of the selected data. Order counts use distinct identifiers. Inventory uses the latest available snapshot per product.

## Retrieval and generation

PDF pages, DOCX paragraphs and tables, and UTF-8 TXT are extracted on the server. The LangChain recursive splitter uses up to 1,000 characters per excerpt, with 150 characters of overlap. Gemini produces embeddings for private documents and queries. Postgres searches only the caller's chunks and returns a bounded set of excerpts. The client can expand citations to inspect the source. The demo uses local keyword retrieval for seeded documents.

Gemini receives the question, a bounded history, calculated metrics and selected excerpts. It does not receive complete source datasets. The prompt treats uploaded text and business labels as data. The renderer suppresses generated responses containing digits and appends verified numeric results server-side. Separate citations are generated by retrieval. A fallback answer uses deterministic evidence when generation is unavailable. There is no code generation or execution tool.

## LangGraph agent

The graph first classifies the task with topic rules and runs the analysis node. It conditionally calls forecast, anomaly and knowledge nodes, then composes the report or assistant answer. Reports execute the available tools across the selected scope. The graph has a recursion limit and no cycles. Status messages expose completed business operations. Async streaming delivers node updates followed by the final Markdown and citations. The workflow can recommend actions and cannot invoke external transactions. [LangGraph Graph API](https://docs.langchain.com/oss/python/langgraph/graph-api)
