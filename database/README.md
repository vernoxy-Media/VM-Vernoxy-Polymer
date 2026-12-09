# Database

PostgreSQL on Supabase. All changes are SQL files that are run in the Supabase SQL editor.

```
database/
  migrations/   numbered, run in order (one file per change, never edit an old one)
  snapshots/    full_schema_and_seed.sql and schema_only.sql: a single-file copy of everything
                for a brand new project. Regenerate after adding a migration.
```

## Migrations

| File | What it does |
| ---- | ------------ |
| `20261017000001_initial_schema.sql` | Tables for masters, stock, orders, batches, dispatch |
| `20261017000002_transactions_rpc.sql` | Stock-affecting database functions |
| `20261017000003_seed_data.sql` | Demo data |
| `20261019000004_users_auth.sql` | `app_users` table and default users |
| `20261021000005_flush_all_database_data.sql` | Admin test-data flush function |
| `20261022000006_integrity_fixes.sql` | Receipt tables, atomic stock/reservation functions, dispatch cancel, BRD fixes |
| `20261023000007_lock_down_for_api_server.sql` | Removes all browser access; only the API server can reach the data |
| `20261024000008_suppliers.sql` | Supplier Management table, indexes, RLS, and seed data |
| `20261024000009_connect_suppliers_schema.sql` | Connects suppliers table to raw_material_receipts and raw_materials via foreign keys |
| `20261028000010_storage_locations.sql` | Storage locations master |
| `20261029000011_flush_include_storage_locations.sql` | Flush function now also clears storage locations |
| `20261030000012_role_master.sql` | Role Master (`app_roles`) and Permission Matrix; users can hold any role. Built-in roles keep their current rules until edited |
| `20261126000018_set_opening_stock.sql` | Saves opening stock and material details in one transaction; one Opening Stock row per material. Run before releasing the app that calls it. Run again if `...000007` is run later |
| `20261126000019_supplier_materials.sql` | `suppliers.material_ids`: the raw materials a supplier supplies. Run before releasing the app that uses it |
| `20261127000020_receipt_lot_no.sql` | `raw_material_receipt_items.lot_no`: unique, system generated Lot No per receipt row. Run before releasing the app that uses it |
| `20261127000021_batch_size.sql` | `batches.batch_size`: quantity per batch; Required Quantity must be divisible by it. Run before releasing the app that uses it |
| `20261127000022_batch_size_part_batch.sql` | Drops the divisible rule: a smaller last batch is allowed. Batch Size must not exceed the Required Quantity. Run after `...000021` |
| `20261127000023_lot_wise_material_issue.sql` | `batch_material_issues.lot_no` / `batch_run_no`; `issue_material_to_batch` saves them and checks the lot balance. Run after `...000020`, before releasing the app that uses it. Do not run `...000006` again afterwards |
| `20261127000024_lot_wise_production_waste.sql` | `waste_records.lot_details`; `record_production_for_batch` saves the lot-wise waste. Run after `...000023`, before releasing the app that uses it. Do not run `...000006` again afterwards |
| `20261128000025_supplier_contacts_locations.sql` | `suppliers.additional_contacts` / `additional_locations`. Run before releasing the app that uses it |
| `20261128000026_create_batch_atomic.sql` | `create_batch_with_details()`: a new batch, its raw materials and its first history rows are saved in one transaction (all or nothing). Until it is run the app saves the old way, so it can be run before or after the release. Redeploy the API server too, so it allows the new function |

## Rules

- Never edit a migration that has already been run. Add a new numbered file.
- Run `...000007` only after the API server is deployed and the frontend uses `VITE_API_URL`.
  It has a rollback block at the bottom of the file.
- Business-critical stock changes (receipt, issue, production, dispatch, waste) run inside database
  functions so they are atomic. The API server only decides which role may call them.
