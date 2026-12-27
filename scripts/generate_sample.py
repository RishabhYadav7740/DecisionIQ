"""Regenerate the synthetic DecisionIQ retail dataset. No external inputs."""
import csv
import math
import random
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "backend"
RNG = random.Random(44)
PRODUCTS = [
    ("Studio Headphones", "Electronics", 149), ("Pocket Speaker", "Electronics", 69),
    ("Brew Set", "Home & Living", 87), ("Linen Throw", "Home & Living", 55),
    ("Trail Pack", "Outdoor", 93), ("Insulated Flask", "Outdoor", 33),
    ("Everyday Tote", "Accessories", 42), ("Travel Pouch", "Accessories", 29),
]
fields = ["Order ID", "Order Date", "Product Name", "Category", "Region", "Quantity",
          "Unit Price", "Revenue", "Cost", "Expenses", "Profit", "Discount", "Inventory Level"]
(ROOT / "datasets").mkdir(exist_ok=True)
with (ROOT / "datasets" / "synthetic_retail.csv").open("w", newline="", encoding="utf-8") as stream:
    writer = csv.writer(stream)
    writer.writerow(fields)
    for day in range(730):
        when = date(2024, 1, 1) + timedelta(days=day)
        for index in range(6):
            product, category, price = RNG.choice(PRODUCTS)
            seasonal = 2.5 * math.sin(2 * math.pi * (day - 180) / 365)
            quantity = max(1, round(5 + day / 250 + seasonal + (when.weekday() >= 5) + RNG.gauss(0, 2)))
            discount = RNG.choice([0, 0, .05, .10, .15])
            if day in (237, 546) and index == 0:
                quantity *= 13
            revenue = round(quantity * price * (1 - discount), 2)
            cost = round(quantity * price * RNG.uniform(.39, .57), 2)
            expenses = round(RNG.uniform(8, 34) + revenue * RNG.uniform(.04, .15), 2)
            writer.writerow([f"ORD-{day * 6 + index + 1:05}", when, product, category,
                             RNG.choice(["East", "West", "Central", "North"]), quantity, price,
                             revenue, cost, expenses, round(revenue - cost - expenses, 2),
                             discount, RNG.randint(7, 175)])
