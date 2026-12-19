#!/usr/bin/env bash
# Dev only: fills the running stack with about four months of appointments, so the
# dashboard and calendar have something to show. Safe to run twice: duplicates are skipped.
set -eu

DB_USERNAME=${DB_USERNAME:-medplatf}
DB_PASSWORD=${DB_PASSWORD:-dev-db-password}

docker exec -i -e MYSQL_PWD="$DB_PASSWORD" medplatf-mysql mysql -u"$DB_USERNAME" medplatf_appointment_db <<'SQL'
INSERT IGNORE INTO appointments
  (doctor_id, patient_id, doctor_keycloak_id, patient_keycloak_id, appointment_datetime,
   status, appointment_type, active_slot, notes, doctor_notes, created_at, updated_at)
WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 170),
slots AS (
  SELECT
    i,
    CAST(ELT(1 + i % 5, 2, 4, 7, 8, 9) AS UNSIGNED) AS doctor_id,
    ELT(1 + i % 5,
        '22222222-2222-4222-8222-222222222222', '44444444-4444-4444-8444-444444444444',
        '77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888',
        '99999999-9999-4999-8999-999999999999') AS doctor_sub,
    CAST(ELT(1 + (i * 7) % 6, 3, 5, 10, 11, 12, 13) AS UNSIGNED) AS patient_id,
    ELT(1 + (i * 7) % 6,
        '33333333-3333-4333-8333-333333333333', '55555555-5555-4555-8555-555555555555',
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd') AS patient_sub,
    TIMESTAMP(DATE_ADD(UTC_DATE(), INTERVAL FLOOR(i * 0.62 + 3 * SIN(i / 6)) - 80 DAY), '08:00:00')
      + INTERVAL (i % 14) * 30 MINUTE AS at_time,
    ELT(1 + i % 4, 'CONSULTATION', 'FOLLOW_UP', 'CHECK_UP', 'VACCINATION') AS kind
  FROM n
)
SELECT
  doctor_id, patient_id, doctor_sub, patient_sub, at_time,
  CASE WHEN i % 9 = 0 THEN 'CANCELLED' WHEN at_time < UTC_TIMESTAMP() THEN 'COMPLETED' ELSE 'SCHEDULED' END,
  kind,
  CASE WHEN i % 9 = 0 THEN NULL ELSE 1 END,
  NULL,
  CASE WHEN i % 9 <> 0 AND at_time < UTC_TIMESTAMP() AND i % 3 = 0
       THEN 'Examined. Stable, continue the current plan and come back if symptoms change.' END,
  at_time, at_time
FROM slots
WHERE WEEKDAY(at_time) < 5 AND NOT (doctor_id = 9 AND WEEKDAY(at_time) = 2);
SQL

echo "Demo appointments in the database: $(docker exec -e MYSQL_PWD="$DB_PASSWORD" medplatf-mysql mysql -N -u"$DB_USERNAME" medplatf_appointment_db -e 'SELECT COUNT(*) FROM appointments')"
