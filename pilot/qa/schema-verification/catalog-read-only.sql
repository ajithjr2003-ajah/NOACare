-- Run through capture-catalog.cjs in its guarded read-only transaction.
-- Catalog metadata only. No reads of application table rows.
WITH relations AS (
  SELECT c.*, n.nspname AS schema_name
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
),
snapshot AS (
  SELECT
    pg_catalog.current_setting('server_version') AS server_version,
    pg_catalog.current_setting('search_path') AS search_path,
    pg_catalog.current_schema() AS current_schema,
    current_user AS current_role,
    (
      SELECT jsonb_agg(to_jsonb(x) ORDER BY x.relname)
      FROM (
        SELECT r.relname, r.relkind, pg_catalog.pg_get_userbyid(r.relowner) AS owner,
               r.relrowsecurity, r.relforcerowsecurity,
               COALESCE(r.relacl, pg_catalog.acldefault(
                 CASE WHEN r.relkind = 'S' THEN 's'::"char" ELSE 'r'::"char" END, r.relowner
               )) AS acl_with_defaults
        FROM relations r
        WHERE r.relkind IN ('r', 'p', 'S', 'v', 'm', 'f')
      ) x
    ) AS relations,
    (
      SELECT jsonb_agg(to_jsonb(x) ORDER BY x.relation, x.position)
      FROM (
        SELECT r.relname AS relation, a.attname AS name, a.attnum AS position,
               pg_catalog.format_type(a.atttypid, a.atttypmod) AS type,
               a.attnotnull AS not_null, a.attidentity AS identity,
               a.attgenerated AS generated,
               pg_catalog.pg_get_expr(ad.adbin, ad.adrelid) AS default_expression,
               a.attacl AS column_acl
        FROM relations r
        JOIN pg_catalog.pg_attribute a ON a.attrelid = r.oid
        LEFT JOIN pg_catalog.pg_attrdef ad ON ad.adrelid = r.oid AND ad.adnum = a.attnum
        WHERE r.relkind IN ('r', 'p', 'v', 'm', 'f') AND a.attnum > 0 AND NOT a.attisdropped
      ) x
    ) AS columns,
    (
      SELECT jsonb_agg(to_jsonb(x) ORDER BY x.relation, x.name)
      FROM (
        SELECT r.relname AS relation, c.conname AS name, c.contype AS type,
               c.convalidated AS validated, c.condeferrable AS deferrable,
               c.condeferred AS initially_deferred, c.confupdtype AS update_action,
               c.confdeltype AS delete_action, c.confmatchtype AS match_type,
               pg_catalog.pg_get_constraintdef(c.oid) AS definition
        FROM relations r
        JOIN pg_catalog.pg_constraint c ON c.conrelid = r.oid
      ) x
    ) AS constraints,
    (
      SELECT jsonb_agg(to_jsonb(x) ORDER BY x.relation, x.name)
      FROM (
        SELECT r.relname AS relation, i.relname AS name, ix.indisunique AS is_unique,
               ix.indisprimary AS is_primary, ix.indisvalid AS valid,
               pg_catalog.pg_get_indexdef(i.oid) AS definition
        FROM relations r
        JOIN pg_catalog.pg_index ix ON ix.indrelid = r.oid
        JOIN pg_catalog.pg_class i ON i.oid = ix.indexrelid
      ) x
    ) AS indexes,
    (
      SELECT jsonb_agg(to_jsonb(x) ORDER BY x.name)
      FROM (
        SELECT r.relname AS name, pg_catalog.format_type(s.seqtypid, NULL) AS type,
               s.seqstart, s.seqincrement, s.seqmin, s.seqmax, s.seqcache, s.seqcycle,
               target.relname AS owned_by_table, col.attname AS owned_by_column,
               d.deptype AS dependency_type
        FROM relations r
        JOIN pg_catalog.pg_sequence s ON s.seqrelid = r.oid
        LEFT JOIN pg_catalog.pg_depend d ON d.classid = 'pg_catalog.pg_class'::regclass
          AND d.refclassid = 'pg_catalog.pg_class'::regclass
          AND d.objid = r.oid AND d.deptype IN ('a', 'i') AND d.refobjsubid > 0
        LEFT JOIN pg_catalog.pg_class target ON target.oid = d.refobjid
        LEFT JOIN pg_catalog.pg_attribute col ON col.attrelid = target.oid AND col.attnum = d.refobjsubid
      ) x
    ) AS sequences,
    (
      SELECT jsonb_agg(to_jsonb(x) ORDER BY x.relation, x.name)
      FROM (
        SELECT r.relname AS relation, t.tgname AS name, t.tgisinternal AS internal,
               t.tgenabled AS enabled, pg_catalog.pg_get_triggerdef(t.oid) AS definition
        FROM relations r
        JOIN pg_catalog.pg_trigger t ON t.tgrelid = r.oid
      ) x
    ) AS triggers,
    (
      SELECT jsonb_agg(to_jsonb(x) ORDER BY x.name, x.arguments)
      FROM (
        SELECT p.proname AS name, p.prokind AS kind,
               pg_catalog.pg_get_function_identity_arguments(p.oid) AS arguments,
               pg_catalog.pg_get_userbyid(p.proowner) AS owner,
               COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner)) AS acl_with_defaults
        FROM pg_catalog.pg_proc p
        JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
      ) x
    ) AS routines,
    (
      SELECT jsonb_agg(to_jsonb(p) ORDER BY p.tablename, p.policyname)
      FROM pg_catalog.pg_policies p
      WHERE p.schemaname = 'public'
    ) AS policies,
    (
      SELECT to_jsonb(x)
      FROM (
        SELECT pg_catalog.pg_get_userbyid(n.nspowner) AS owner,
               COALESCE(n.nspacl, pg_catalog.acldefault('n', n.nspowner)) AS acl_with_defaults
        FROM pg_catalog.pg_namespace n
        WHERE n.nspname = 'public'
      ) x
    ) AS public_schema_permissions,
    (
      SELECT to_jsonb(x)
      FROM (
        SELECT r.rolname, r.rolsuper, r.rolinherit, r.rolcreaterole, r.rolcreatedb,
               r.rolcanlogin, r.rolreplication, r.rolbypassrls
        FROM pg_catalog.pg_roles r
        WHERE r.rolname = current_user
      ) x
    ) AS inspection_role_attributes
)
SELECT to_jsonb(snapshot) AS catalog FROM snapshot;
