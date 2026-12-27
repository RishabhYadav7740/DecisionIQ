# Technical notes

## Data flow

Data Studio parses sales files with Pandas, checks mapping and types, and returns standard-shaped JSON to the browser. Date and revenue are required. It can remove exact duplicates and invalid required rows when approved. IQR checks identify records to review without removing them. The selected rows and filters are sent with every API request.

Revenue sums reported sales. Net profit uses the mapped value or revenue less product costs and operating expenses if both are present. Profit margin uses revenue of records with known profit. Order count uses distinct order IDs. Growth compares the last two consecutive months in the selected range, and date filters can produce partial months. Regional results require a region field.

## Models

Weekly forecasting uses prior observations, lag features, rolling averages, and calendar seasonality. The selected model minimizes validation MAE over earlier expanding-window folds. Testing uses the later period at four-week rolling origins. The backend refits the selected method for the requested forecast. It projects from the last complete week and explains when history is insufficient. Isolation Forest refits on the selected transactions and ranks scores; the review text highlights a numerical feature far from its median.

## Retrieval and reports

LangChain divides extracted text into overlapping passages. Scikit-learn's hashing vectorizer embeds them into one normalized sparse space. Dot product equals cosine similarity for these vectors. The highest matching excerpts retain document name, page and passage number. Search vectors are computed from the active request corpus, so removing a document removes it from future searches.

Gemini receives selected calculations and relevant allowed excerpts, not the full sales table. Uploaded text is supplied as untrusted evidence. Calculated evidence is presented as real tables separately, even when Gemini is down.

A single bounded LangGraph workflow plans the chosen tools, always summarizes the data, and conditionally forecasts, checks anomalies or retrieves documents. It composes a cited Markdown report from actual outputs. The deterministic what-if calculator scales product costs proportionally with revenue and changes operating expenses independently.
