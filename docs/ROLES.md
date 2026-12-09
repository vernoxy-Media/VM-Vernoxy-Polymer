# Roles and permissions

Source: BRD VM-036 (Doc 1 section 1.4, Doc 2 section 1.5). Enforced in the UI (`apps/web/src/lib/permissions.ts`)
and on the server (`apps/api/src/permissions.ts`).

Built-in roles: Admin, Purchase / Store User, Production Manager, Sales User, Dispatch Team.
Admins can add more roles and change what each role can do in **User Management > Roles** and
**User Management > Permission Matrix** (see "Role Master and Permission Matrix" at the end of this file).

## Who can change which data (server rules)

| Data | Roles allowed to write |
| ---- | ---------------------- |
| Raw materials, stock ledger, receipts | Admin, Purchase / Store User |
| Units, categories, waste reasons | Admin |
| Grades, recipes | Admin, Production Manager |
| Customers, enquiries | Admin, Sales User |
| Sales orders | Admin, Sales User, Production Manager, Dispatch Team (status and quantities follow batches and dispatches) |
| Batches, production entries | Admin, Production Manager |
| Batch issue history | Admin, Production Manager, Purchase / Store User |
| Dispatches | Admin, Dispatch Team |
| Grade stock ledger, waste records | Admin directly; everyone else only through the database functions below |
| Audit log | any signed-in user can add; only Admin can delete |
| Users | Admin only (never through the data gateway) |

Reads are allowed for every signed-in user; the UI hides the screens a role may not open.

## Database functions (stock-affecting actions)

| Function | Roles |
| -------- | ----- |
| `record_stock_movement` (receipt approve / cancel, adjustments) | Admin, Purchase / Store User |
| `adjust_reserved_qty` (plan / edit / cancel batch) | Admin, Production Manager |
| `issue_material_to_batch` | Admin, Purchase / Store User, Production Manager |
| `record_production_for_batch`, `record_grade_waste` | Admin, Production Manager |
| `cancel_grade_waste`, `record_grade_stock_adjustment`, `flush_all_database_data` | Admin |
| `execute_dispatch`, `cancel_dispatch` | Admin, Dispatch Team (a Dispatched record can be cancelled by Admin only) |
| `cascade_customer_rename` | Admin, Sales User |

Anything not listed here is refused by the server.

## Role Master and Permission Matrix

Set up once by running `database/migrations/20261030000012_role_master.sql`. Until then the app behaves exactly as
before with the five built-in roles.

**Role Master** (User Management > Roles): create roles, edit their description, activate / deactivate them, delete
unused custom roles. A role name cannot be changed once created (users point at it). A role cannot be deactivated while
active users hold it, and cannot be deleted while any user holds it. Inactive roles cannot be given to new users.

**Permission Matrix** (User Management > Permission Matrix): for each role, tick what it can do in each module.
Modules and actions mirror the flags the code already uses (View, Create, Edit, Deactivate, Adjust Stock, Approve, Cancel,
Activate, Close, Create Batch, Create Dispatch, Issue Material, Record Production, Trial Result, Record Waste,
Cancel Waste, Dispatch). **View** is required for every other action in a module.
Dispatch Management has its own **Edit** (changing a Draft dispatch); it is separate from Create.
Migration 14 gives Edit to every saved role that already had Create on Dispatch Management, so nothing changes for them.

| Role | Behaviour |
| ---- | --------- |
| Admin | Always full access. Locked: cannot be edited, deactivated or deleted, so nobody can be locked out. |
| Built-in roles (never edited) | Exactly the rules in this file. The matrix shows them as the starting point. |
| Built-in roles (edited) | The saved matrix. **Reset to default** returns to the rules in this file. |
| Custom roles | Only what the matrix grants (a new role starts with nothing, or a copy of another role). |

Always Admin-only, never part of the matrix: User Management, Role Master, Master Data (units, categories, waste reasons,
storage locations), Audit Trail and Flush Test Data.

**Where it is enforced**

- Screens: menus, routes, buttons and actions follow the matrix (`apps/web/src/lib/permissions.ts`).
- Server: the API reads the same matrix from the database (cached for a few seconds) and uses it for the data gateway,
  turning permissions into allowed table writes and database functions (`apps/api/src/rolePermissions.ts`). Roles without a
  saved matrix keep using the hard-coded tables above. If roles cannot be read, the server refuses the request instead of
  falling back to rules that may be more generous.
- A person signed in when their role is edited gets the new permissions the next time they sign in or reload.
