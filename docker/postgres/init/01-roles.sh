#!/bin/sh
# Creates the two roles production uses, so local development catches missing permissions early:
#   cucbong_migrate  owns the database and runs `pnpm db:migrate` (DDL rights)
#   cucbong_app      used by the running server (read/write rows only, no DDL)
# Runs once, when the data volume is first created (see docker-compose.yml).
set -eu

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v db="$POSTGRES_DB" -v migrate_pw="$DB_MIGRATE_PASSWORD" -v app_pw="$DB_APP_PASSWORD" <<'SQL'
CREATE ROLE cucbong_migrate LOGIN PASSWORD :'migrate_pw';
CREATE ROLE cucbong_app LOGIN PASSWORD :'app_pw';

ALTER DATABASE :"db" OWNER TO cucbong_migrate;
REVOKE ALL ON DATABASE :"db" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db" TO cucbong_app;

ALTER SCHEMA public OWNER TO cucbong_migrate;
GRANT USAGE ON SCHEMA public TO cucbong_app;

-- Tables and sequences created later by the migration role are usable by the app role.
ALTER DEFAULT PRIVILEGES FOR ROLE cucbong_migrate IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO cucbong_app;
ALTER DEFAULT PRIVILEGES FOR ROLE cucbong_migrate IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO cucbong_app;
SQL
