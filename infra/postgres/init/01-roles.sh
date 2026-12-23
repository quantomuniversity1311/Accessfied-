#!/bin/sh
# Runs once when the data volume is first created. Creates two roles:
#   QA_DB_OWNER_USER - owns the schema; used only by Flyway migrations.
#   QA_DB_USER       - runtime role for the API; DML only, no DDL, no update/delete on history tables
#                      (granted by migration V2).
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v owner="$QA_DB_OWNER_USER" -v owner_pw="$QA_DB_OWNER_PASSWORD" \
  -v app="$QA_DB_USER" -v app_pw="$QA_DB_PASSWORD" -v db="$POSTGRES_DB" <<'SQL'
CREATE ROLE :"owner" LOGIN PASSWORD :'owner_pw';
CREATE ROLE :"app" LOGIN PASSWORD :'app_pw' NOSUPERUSER NOCREATEDB NOCREATEROLE;
CREATE SCHEMA qa AUTHORIZATION :"owner";
REVOKE ALL ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA qa FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db" TO :"owner", :"app";
ALTER ROLE :"owner" SET search_path = qa;
ALTER ROLE :"app" SET search_path = qa;
SQL
