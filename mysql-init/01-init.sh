#!/bin/sh
# Runs once, on an empty data volume. Credentials come from the container environment.
# No -u: without the executable bit, the MySQL image sources this file, and -u then breaks its entrypoint.
set -e
: "${DB_USERNAME:?DB_USERNAME is required}"
: "${DB_PASSWORD:?DB_PASSWORD is required}"

# Escape for a single-quoted SQL string.
sql_escape() { printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e "s/'/''/g"; }
user=$(sql_escape "$DB_USERNAME")
pass=$(sql_escape "$DB_PASSWORD")

MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql --protocol=socket -uroot <<SQL
CREATE DATABASE IF NOT EXISTS medplatf_user_db;
CREATE DATABASE IF NOT EXISTS medplatf_appointment_db;
CREATE USER IF NOT EXISTS '$user'@'%' IDENTIFIED BY '$pass';
GRANT ALL PRIVILEGES ON medplatf_user_db.* TO '$user'@'%';
GRANT ALL PRIVILEGES ON medplatf_appointment_db.* TO '$user'@'%';
FLUSH PRIVILEGES;
SQL
