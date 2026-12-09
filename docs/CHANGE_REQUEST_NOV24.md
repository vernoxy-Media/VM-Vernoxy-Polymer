# Change Request, November 2026

Everything here is additive: existing screens, data and rules behave exactly as before unless a new field is used.

## Deploy

1. Run `database/migrations/20261124000013_change_request_nov24.sql` on the database (safe to run more than once).
2. Deploy the web app. The API server needs no change (no new tables).

The app still works if step 1 is skipped: the new fields are only sent when they hold a value.

## What changed

| Area | Change |
| --- | --- |
| Supplier Master | **Material Categories Supplied** (tick boxes). Stored in `suppliers.material_category_ids`. |
| Customer Master | The existing contact and address are the **Primary Contact / Primary Address & Location**. **Additional Contacts / Locations** are stored in `customers.additional_contacts` / `additional_locations`. Enquiries, orders, dispatch and rename logic still use the primary fields. |
| Material Receipt | Optional **Material Category**. Choosing a supplier fills it from the Supplier Master (one category: filled; several: pick one; none: all categories). A chosen category narrows the material list. |
| Raw Material list | **Lot No** column = lot of the latest *Approved* receipt that has one. Derived from receipts, nothing extra is stored, so cancelled or draft receipts never count. |
| Batch number | `MMDDYY/A/001`: batch date, fixed series `A`, running sequence that does **not** reset daily. Starts at 001; old `BT-xxx` batches keep their number. One function (`lib/batchNumber.ts`) is used by all three places that create a number. |
| Grade Master | Optional **Filler % (Glass)**. |
| Raw Material | **Glass Fibre item** marker (`raw_materials.item_type`), used for feeder F2. |
| Formulation (BOM) | F1/F2 formulation on the Grade Recipes screen (see below). |
| Roles & permissions | Already in place (migration 12). Formulation approve uses the existing recipe **Activate** permission (Admin). |

## Formulation (F1 / F2)

* `Create Formulation (F1/F2)` and `Convert to Formulation` (Shuffle icon on a quantity recipe) on **Grade Recipes**. The classic *Create Recipe* is unchanged.
* The maths is in `lib/formulation.ts` (client, live) and in two database triggers (server): F2 % = 100 − F1 %, `% of total = % of F1 × F1 % / 100`, `per 1 kg = % of total / 100`, rounding difference goes to the largest F1 line. Whatever the browser posts for F2, `% of total` and `per 1 kg` is ignored.
* Every line also stores the kg quantity of the standard batch (`quantity`), so batches, reservations and stock issue read a formulation exactly like a classic recipe.
* Lifecycle `DRAFT → TRIAL → APPROVED → OBSOLETE` (`formula_status`). The classic `status` follows it: Draft/Trial → Draft, Approved → Active, Obsolete → Inactive.
* Approved is locked (screen and database). Changes go through **Copy to new version**, which creates a new Draft that needs a reason for change and a new approval; approving it makes the previous version Obsolete.
* Approving also retires any other Active recipe of the grade, as a normal activation does.
* Existing quantity recipes are never converted automatically. *Convert* opens a new Draft; the old recipe stays Active until the new one is approved.
* Versions share one sequence per grade (`V1`, `V2`, ...), so the first formulation of a grade that already has a quantity recipe is `V2` and needs a reason for change.

## Defaults chosen where the request was silent

* Expected yield % is information only (it does not change material requirements).
* Only the Admin approves a formulation.
* A formulation can be moved to Trial and back to Draft; a Trial formulation is not used for batches until approved.
