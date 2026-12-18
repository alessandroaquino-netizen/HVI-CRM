-- HVI CRM — production pre-check for phase D (READ ONLY: changes nothing). One result table; send it back before running 01.
SELECT 'table: ' || t AS item, (to_regclass('public.' || t) IS NOT NULL)::text AS value
  FROM unnest(ARRAY['dtc_invoices','dtc_product_aliases','kpis','kpi_values','rocks','team_meetings']) AS t
UNION ALL
SELECT 'user: ' || email, role || ' · ' || status FROM app_users
UNION ALL
SELECT 'supplier value on products: ' || coalesce(manufacturer, '(empty)'), count(*)::text FROM dtc_products GROUP BY manufacturer
ORDER BY 1;
