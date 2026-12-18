# Production package, phase D (rounds 7 and 8, Dec 2026)

1. Run `00_precheck_READ_ONLY.sql`. Every table must say `true`. Check that `info@` (Adriana) and `support@`
   (Tony) are both in the user list. The SQL makes them administrators with supplier and CEO access; `alessandro.aquino@` gets supplier access only.
2. Run `01_run_in_production.sql`, then merge the pull request **right away**. In between, the live app shows codes instead of supplier names.
3. Everyone signs out and back in.
4. Check as `info@` and `support@`: supplier names, DTC Invoices, the CEO tab. Then as a team member: "Supplier A…", no invoices, no CEO tab.
5. Only then give the team access (User Management). Suggested pages: DTC Products, DTC Calendar, Marketing Ops, Scorecard & Rocks.

What changes for people without the supplier permission (admins included): code names, no DTC Invoices page, no cost per unit.
Payment terms: the main supplier becomes 40/60 for new invoices; recorded amounts do not change.

Rollback: reverting the Netlify deploy restores the old screens, but the database keeps the codes and restrictions, so the old
screens would show codes. To give someone back their access, set `can_see_suppliers` / `can_see_ceo` on their `app_users` row.
Do not run `migration_kpi.sql` or `migration_dtc_invoices.sql` again without running these two rounds afterwards: they restore wider access.
