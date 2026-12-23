-- Least-privilege runtime role (LLD p.17: "Restrict writes to the runtime role and no update/delete
-- privileges in application"). Flyway runs as the schema owner; the API connects as ${appRole}.
-- If the role does not exist (e.g. a throwaway test database), this migration is a no-op and the
-- append-only triggers from V1 remain the enforcing control.
do $$
declare
    r text := '${appRole}';
begin
    if r <> '' and exists (select 1 from pg_roles where rolname = r) then
        execute format('grant usage on schema %I to %I', current_schema(), r);
        execute format('grant select, insert, update, delete on all tables in schema %I to %I', current_schema(), r);
        -- History tables: insert and read only.
        execute format('revoke update, delete, truncate on audit_event, scan_attempt from %I', r);
        execute format('alter default privileges in schema %I grant select, insert, update, delete on tables to %I', current_schema(), r);
    end if;
end $$;
