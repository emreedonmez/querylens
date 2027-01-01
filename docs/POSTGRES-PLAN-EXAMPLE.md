# PostgreSQL Plan Inspector Example

This guide provides a paste-ready, **illustrative (synthetic)** PostgreSQL `EXPLAIN (FORMAT JSON)` plan so you can try the [PostgreSQL plan inspector](https://emreedonmez.github.io/querylens/?view=postgres&lang=en) ([Türkçe](https://emreedonmez.github.io/querylens/?view=postgres&lang=tr)) without a PostgreSQL server or a real query plan.

## Synthetic JSON example

Copy the JSON array below. The table name (`sample_orders`), index name (`idx_sample_orders_created_at`), and row counts are fictional and for illustration only.

```json
[
  {
    "Plan": {
      "Node Type": "Limit",
      "Plan Rows": 10,
      "Plans": [
        {
          "Node Type": "Index Scan",
          "Relation Name": "sample_orders",
          "Index Name": "idx_sample_orders_created_at",
          "Plan Rows": 120
        }
      ]
    }
  }
]
```

## Steps

1. Open the [PostgreSQL view (English)](https://emreedonmez.github.io/querylens/?view=postgres&lang=en) or the [PostgreSQL view (Turkish)](https://emreedonmez.github.io/querylens/?view=postgres&lang=tr).
2. Scroll to **Inspect your own plan** (Turkish: **Kendi sorgu planını incele**).
3. Paste the JSON array above into the **PostgreSQL EXPLAIN JSON** text box.
4. Click **Inspect plan** (Turkish: **Planı incele**).

## Expected output

The inspector renders a two-line indented tree from the parent `Limit` node and its child `Index Scan` node:

```text
Limit · ≈ 10
  Index Scan · sample_orders · idx_sample_orders_created_at · ≈ 120
```

## Reading the numbers

The `≈ 10` and `≈ 120` values come from each node's `Plan Rows` field. They are planner **estimated row counts**, not actual row counts and **not timings**. To measure execution time, run the workload in the browser PGlite lab or in your own PostgreSQL database.
