#!/usr/bin/env bash
# End-to-end API checks against the running dev stack (docker compose up). Dev only:
# it uses the password-grant client and creates throwaway Keycloak clients and users.
set -u

KC=http://localhost:8080
USERS=http://localhost:8081
APPTS=http://localhost:5000
WEB=http://localhost:3000
KEY=${API_KEY:-dev-api-key}
ADMIN_PW=${KEYCLOAK_ADMIN_PASSWORD:-dev-admin-password}
PASS='Passw0rd!'
RUN=$(date +%s)
pass=0
fail=0

check() { # name expected actual
  if [ "$2" = "$3" ]; then pass=$((pass + 1)); printf 'ok    %s\n' "$1"
  else fail=$((fail + 1)); printf 'FAIL  %s (expected %s, got %s)\n' "$1" "$2" "$3"; fi
}
token() { # username [client] [realm]
  curl -s "$KC/realms/${3:-medplatf}/protocol/openid-connect/token" -d grant_type=password \
    -d "client_id=${2:-medplatf-api-tests}" -d "username=$1" --data-urlencode "password=$PASS" \
    | sed -E 's/.*"access_token":"([^"]+)".*/\1/'
}
code() { # token url [curl args...]
  local t=$1 u=$2; shift 2
  curl -s -o /dev/null -w '%{http_code}' -H "X-API-Key: $KEY" -H "Authorization: Bearer $t" "$@" "$u"
}
json_id() { sed -E 's/.*"id":([0-9]+).*/\1/'; }

# The demo accounts ship with a temporary password, which the password grant refuses. This
# local check script makes the demo password permanent first (it overwrites any password
# you chose for these accounts; do not run it against a realm you care about).
KC_ADMIN=$(curl -s "$KC/realms/master/protocol/openid-connect/token" -d grant_type=password -d client_id=admin-cli \
  -d username=admin --data-urlencode "password=$ADMIN_PW" | sed -E 's/.*"access_token":"([^"]+)".*/\1/')
for u in admin1 admin2 doctor1 doctor2 doctor3 doctor4 doctor5 patient1 patient2 patient3 patient4 patient5 patient6; do
  uid=$(curl -s -H "Authorization: Bearer $KC_ADMIN" "$KC/admin/realms/medplatf/users?username=$u&exact=true" | sed -E 's/^\[\{"id":"([^"]+)".*/\1/')
  curl -s -o /dev/null -X PUT -H "Authorization: Bearer $KC_ADMIN" -H 'Content-Type: application/json' \
    "$KC/admin/realms/medplatf/users/$uid/reset-password" -d "{\"type\":\"password\",\"value\":\"$PASS\",\"temporary\":false}"
done

ADMIN=$(token admin1); DOCTOR=$(token doctor1); PATIENT=$(token patient1)
# A Monday N weeks out, at 10:00 clinic time, so every slot falls inside working hours.
when() { date -u -d "next monday + $(($1 * 7)) days" +%Y-%m-%dT09:00:00Z; }

echo '--- valid token, both services, and through nginx'
check 'user-service: valid token' 200 "$(code "$ADMIN" $USERS/api/users)"
check 'appointment-service: valid token' 200 "$(code "$ADMIN" $APPTS/api/appointments)"
check 'nginx injects the key (no X-API-Key sent)' 200 "$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $ADMIN" $WEB/api/users)"
check 'nginx routes appointments' 200 "$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $ADMIN" $WEB/api/appointments)"
check 'nginx healthz' 200 "$(curl -s -o /dev/null -w '%{http_code}' $WEB/healthz)"
check 'SPA fallback route' 200 "$(curl -s -o /dev/null -w '%{http_code}' $WEB/appointments)"

echo '--- API key'
for url in $USERS/api/users $APPTS/api/appointments; do
  check "missing key $url" 401 "$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $ADMIN" $url)"
  check "wrong key $url" 401 "$(curl -s -o /dev/null -w '%{http_code}' -H 'X-API-Key: wrong' -H "Authorization: Bearer $ADMIN" $url)"
done
check 'API key absent from browser bundle' 0 "$(docker exec medplatf-frontend sh -c "grep -rl '$KEY' /usr/share/nginx/html | wc -l")"

echo '--- bad tokens (real Keycloak-signed where possible)'
kc() { curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $KC_ADMIN" -H 'Content-Type: application/json' "$@"; }

NOAUD=verify-noaud-$RUN
SHORT=verify-short-$RUN
kc -X POST "$KC/admin/realms/medplatf/clients" -d "{\"clientId\":\"$NOAUD\",\"publicClient\":true,\"directAccessGrantsEnabled\":true}" >/dev/null
kc -X POST "$KC/admin/realms/medplatf/clients" -d "{\"clientId\":\"$SHORT\",\"publicClient\":true,\"directAccessGrantsEnabled\":true,\"attributes\":{\"access.token.lifespan\":\"1\"},\"protocolMappers\":[{\"name\":\"aud\",\"protocol\":\"openid-connect\",\"protocolMapper\":\"oidc-audience-mapper\",\"config\":{\"included.custom.audience\":\"account\",\"access.token.claim\":\"true\"}}]}" >/dev/null
NOAUD_T=$(token admin1 "$NOAUD")
EXPIRED_T=$(token admin1 "$SHORT")
for url in $USERS/api/users $APPTS/api/appointments; do
  check "wrong audience $url" 401 "$(code "$NOAUD_T" $url)"
  check "wrong issuer (master realm token) $url" 401 "$(code "$KC_ADMIN" $url)"
  check "garbage token $url" 401 "$(code not.a.jwt $url)"
  check "no token $url" 401 "$(curl -s -o /dev/null -w '%{http_code}' -H "X-API-Key: $KEY" $url)"
done

echo '--- wrong role'
check 'patient cannot list users' 403 "$(code "$PATIENT" $USERS/api/users)"
check 'doctor cannot delete a patient' 403 "$(code "$DOCTOR" $USERS/api/patients/3 -X DELETE)"
check 'doctor cannot book' 403 "$(code "$DOCTOR" $APPTS/api/appointments -X POST -H 'Content-Type: application/json' -d '{}')"
check 'patient cannot change status' 403 "$(code "$PATIENT" $APPTS/api/appointments/1/status -X PUT -H 'Content-Type: application/json' -d '{"status":"COMPLETED"}')"
check 'doctor cannot use patients/me' 403 "$(code "$DOCTOR" $USERS/api/patients/me)"
check 'patient cannot use doctors/me' 403 "$(code "$PATIENT" $USERS/api/doctors/me)"
check 'patient cannot read another user' 403 "$(code "$PATIENT" $USERS/api/users/5)"
check 'patient cannot overwrite another user' 403 "$(code "$PATIENT" $USERS/api/users/5 -X PUT -H 'Content-Type: application/json' -d '{"username":"hijack","email":"h@x.test"}')"

echo '--- /me and seeded linking'
check 'patient me' 200 "$(code "$PATIENT" $USERS/api/patients/me)"
check 'doctor me' 200 "$(code "$DOCTOR" $USERS/api/doctors/me)"
check 'patient me is patient1' 3 "$(curl -s -H "X-API-Key: $KEY" -H "Authorization: Bearer $PATIENT" $USERS/api/patients/me | json_id)"

echo '--- appointments: ownership'
post() { curl -s -X POST -H "X-API-Key: $KEY" -H "Authorization: Bearer $1" -H 'Content-Type: application/json' -d "$2" -w '\n%{http_code}' $APPTS/api/appointments; }
SLOT_A=$(when $((RUN % 300 + 30)))
SLOT_B=$(when $((RUN % 300 + 31)))

OTHER=$(post "$ADMIN" "{\"doctor_id\":4,\"patient_id\":5,\"appointment_datetime\":\"$SLOT_A\"}")
check 'admin books for patient2 and doctor2' 201 "$(echo "$OTHER" | tail -1)"
OTHER_ID=$(echo "$OTHER" | head -1 | json_id)
OWN=$(post "$PATIENT" "{\"doctor_id\":2,\"patient_id\":3,\"appointment_datetime\":\"$SLOT_A\"}")
check 'patient1 books for themselves' 201 "$(echo "$OWN" | tail -1)"
OWN_ID=$(echo "$OWN" | head -1 | json_id)

check 'patient1 cannot book for patient2' 403 "$(post "$PATIENT" "{\"doctor_id\":2,\"patient_id\":5,\"appointment_datetime\":\"$SLOT_B\"}" | tail -1)"
check 'double booking' 409 "$(post "$ADMIN" "{\"doctor_id\":2,\"patient_id\":5,\"appointment_datetime\":\"$SLOT_A\"}" | tail -1)"
check 'past booking' 400 "$(post "$ADMIN" '{"doctor_id":2,"patient_id":3,"appointment_datetime":"2020-01-01T10:00:00Z"}' | tail -1)"
check 'unknown doctor' 404 "$(post "$ADMIN" "{\"doctor_id\":999,\"patient_id\":3,\"appointment_datetime\":\"$SLOT_B\"}" | tail -1)"
check 'admin books doctor2 for patient1' 201 "$(post "$ADMIN" "{\"doctor_id\":4,\"patient_id\":3,\"appointment_datetime\":\"$SLOT_B\"}" | tail -1)"

LIST=$(curl -s -H "X-API-Key: $KEY" -H "Authorization: Bearer $PATIENT" $APPTS/api/appointments)
check 'patient1 list never contains patient2' 0 "$(echo "$LIST" | grep -c '"patientId":5')"
check 'patient1 list contains own' 1 "$(echo "$LIST" | grep -c "\"id\":$OWN_ID")"
check 'patient1 cannot open patient2 appointment' 403 "$(code "$PATIENT" $APPTS/api/appointments/$OTHER_ID)"
check 'patient1 cannot delete patient2 appointment' 403 "$(code "$PATIENT" $APPTS/api/appointments/$OTHER_ID -X DELETE)"
check 'doctor1 cannot open doctor2 appointment' 403 "$(code "$DOCTOR" $APPTS/api/appointments/$OTHER_ID)"
check 'doctor1 cannot change doctor2 appointment' 403 "$(code "$DOCTOR" $APPTS/api/appointments/$OTHER_ID/status -X PUT -H 'Content-Type: application/json' -d '{"status":"CANCELLED"}')"
check 'doctor1 changes own appointment' 200 "$(code "$DOCTOR" $APPTS/api/appointments/$OWN_ID/status -X PUT -H 'Content-Type: application/json' -d '{"status":"COMPLETED"}')"
check 'missing appointment' 404 "$(code "$ADMIN" $APPTS/api/appointments/999999)"

echo '--- features: cancel, reschedule, notes, availability'
put() { curl -s -o /dev/null -w '%{http_code}' -X PUT -H "X-API-Key: $KEY" -H "Authorization: Bearer $1" -H 'Content-Type: application/json' -d "$3" "$APPTS/api/appointments/$2"; }
SLOT_C=$(when $((RUN % 300 + 40)))
SLOT_D=$(when $((RUN % 300 + 41)))
F=$(post "$PATIENT" "{\"doctor_id\":2,\"patient_id\":3,\"appointment_datetime\":\"$SLOT_C\"}")
F_ID=$(echo "$F" | head -1 | json_id)
check 'patient books a second appointment' 201 "$(echo "$F" | tail -1)"
AVAIL=$(curl -s -G -H "X-API-Key: $KEY" -H "Authorization: Bearer $(token patient2)" --data-urlencode doctor_id=2 --data-urlencode "from=$SLOT_C" --data-urlencode "to=$SLOT_D" $APPTS/api/appointments/availability)
check 'patient2 sees the taken time' 1 "$(echo "$AVAIL" | grep -c "${SLOT_C%Z}")"
check 'availability says nothing about who' 0 "$(echo "$AVAIL" | grep -c -E 'patient|Patient')"
check 'patient reschedules own' 200 "$(put "$PATIENT" "$F_ID/reschedule" "{\"appointment_datetime\":\"$SLOT_D\"}")"
check 'patient2 cannot reschedule it' 403 "$(put "$(token patient2)" "$F_ID/reschedule" "{\"appointment_datetime\":\"$SLOT_C\"}")"
check 'reschedule into a taken slot' 409 "$(put "$PATIENT" "$F_ID/reschedule" "{\"appointment_datetime\":\"$SLOT_A\"}")"
check 'doctor writes notes' 200 "$(put "$DOCTOR" "$F_ID/doctor-notes" '{"doctor_notes":"Rest for a week."}')"
check 'patient cannot write notes' 403 "$(put "$PATIENT" "$F_ID/doctor-notes" '{"doctor_notes":"No."}')"
check 'other doctor cannot write notes' 403 "$(put "$(token doctor2)" "$F_ID/doctor-notes" '{"doctor_notes":"No."}')"
check 'patient reads the notes' 1 "$(curl -s -H "X-API-Key: $KEY" -H "Authorization: Bearer $PATIENT" $APPTS/api/appointments/$F_ID | grep -c 'Rest for a week.')"
check 'patient cannot complete it' 403 "$(put "$PATIENT" "$F_ID/status" '{"status":"COMPLETED"}')"
check 'patient cancels own' 200 "$(put "$PATIENT" "$F_ID/status" '{"status":"CANCELLED"}')"
check 'cancelled appointment cannot move' 409 "$(put "$PATIENT" "$F_ID/reschedule" "{\"appointment_datetime\":\"$SLOT_C\"}")"
check 'cancelled slot is free again' 201 "$(post "$ADMIN" "{\"doctor_id\":2,\"patient_id\":5,\"appointment_datetime\":\"$SLOT_D\"}" | tail -1)"

echo '--- working hours and names'
SUNDAY=$(date -u -d "next sunday + 70 days" +%Y-%m-%dT09:00:00Z)
check 'booking on a day off' 409 "$(post "$ADMIN" "{\"doctor_id\":2,\"patient_id\":3,\"appointment_datetime\":\"$SUNDAY\"}" | tail -1)"
check 'patient reads a schedule' 200 "$(code "$PATIENT" $USERS/api/doctors/4/schedule)"
check 'doctor cannot change another schedule' 403 "$(code "$DOCTOR" $USERS/api/doctors/4/schedule -X PUT -H 'Content-Type: application/json' -d '{"days":[]}')"
check 'doctor has a real name' 1 "$(curl -s -H "X-API-Key: $KEY" -H "Authorization: Bearer $PATIENT" $USERS/api/doctors/4 | grep -c '"fullName":"Nadia Haddad"')"

echo '--- patient file'
ENTRY='{"type":"ALLERGY","title":"Latex"}'
check 'patient reads own file' 200 "$(code "$PATIENT" $USERS/api/patients/3/file)"
check 'patient cannot read another file' 403 "$(code "$PATIENT" $USERS/api/patients/5/file)"
check 'doctor reads a file' 200 "$(code "$DOCTOR" $USERS/api/patients/5/file)"
check 'doctor adds an entry' 201 "$(code "$DOCTOR" $USERS/api/patients/5/file/entries -X POST -H 'Content-Type: application/json' -d "$ENTRY")"
check 'patient cannot add an entry' 403 "$(code "$PATIENT" $USERS/api/patients/3/file/entries -X POST -H 'Content-Type: application/json' -d "$ENTRY")"
check 'entry for a missing patient' 404 "$(code "$DOCTOR" $USERS/api/patients/9999/file/entries -X POST -H 'Content-Type: application/json' -d "$ENTRY")"

echo '--- every dev account'
for pair in doctor1:doctors:2 doctor2:doctors:4 doctor3:doctors:7 doctor4:doctors:8 doctor5:doctors:9 patient1:patients:3 patient2:patients:5 patient3:patients:10 patient4:patients:11 patient5:patients:12 patient6:patients:13; do
  IFS=: read -r who kind id <<EOF
$pair
EOF
  check "$who signs in and gets profile $id" "$id" "$(curl -s -H "X-API-Key: $KEY" -H "Authorization: Bearer $(token "$who")" $USERS/api/$kind/me | json_id)"
done
check 'patient updates own profile' 200 "$(code "$(token patient2)" $USERS/api/patients/5 -X PUT -H 'Content-Type: application/json' -d '{"userId":5,"dateOfBirth":"1985-11-30","bloodType":"A-","medicalHistory":"Penicillin allergy."}')"
check 'patient cannot update another profile' 403 "$(code "$(token patient2)" $USERS/api/patients/3 -X PUT -H 'Content-Type: application/json' -d '{"userId":3,"dateOfBirth":"1990-04-12"}')"
check 'second admin signs in' 200 "$(code "$(token admin2)" $USERS/api/users)"
check 'wrong password is refused' 401 "$(curl -s -o /dev/null -w '%{http_code}' "$KC/realms/medplatf/protocol/openid-connect/token" -d grant_type=password -d client_id=medplatf-api-tests -d username=admin1 -d password=wrong)"

echo '--- real first-login linking'
newuser() { # username email
  kc -X POST "$KC/admin/realms/medplatf/users" -d "{\"username\":\"$1\",\"email\":\"$2\",\"emailVerified\":true,\"enabled\":true,\"firstName\":\"V\",\"lastName\":\"V\",\"credentials\":[{\"type\":\"password\",\"value\":\"$PASS\",\"temporary\":false}]}" >/dev/null
  local id role
  id=$(curl -s -H "Authorization: Bearer $KC_ADMIN" "$KC/admin/realms/medplatf/users?username=$1&exact=true" | sed -E 's/^\[\{"id":"([^"]+)".*/\1/')
  role=$(curl -s -H "Authorization: Bearer $KC_ADMIN" "$KC/admin/realms/medplatf/roles/PATIENT")
  kc -X POST "$KC/admin/realms/medplatf/users/$id/role-mappings/realm" -d "[$role]" >/dev/null
}
newrow() { curl -s -X POST -H "X-API-Key: $KEY" -H "Authorization: Bearer $ADMIN" -H 'Content-Type: application/json' -d "{\"username\":\"$1\",\"email\":\"$2\"}" $USERS/api/users | json_id; }

ROW=$(newrow "link$RUN" "link$RUN@medplatf.test")
curl -s -o /dev/null -X POST -H "X-API-Key: $KEY" -H "Authorization: Bearer $ADMIN" -H 'Content-Type: application/json' -d "{\"userId\":$ROW,\"dateOfBirth\":\"1990-01-01\"}" $USERS/api/patients
newuser "link$RUN" "link$RUN@medplatf.test"
LINK_T=$(token "link$RUN")
check 'fresh login links and gets its profile from /me' "$ROW" "$(curl -s -H "X-API-Key: $KEY" -H "Authorization: Bearer $LINK_T" $USERS/api/patients/me | json_id)"
check 'second call stays linked' 200 "$(code "$LINK_T" $USERS/api/patients/me)"

newrow "amb1$RUN" "amb1$RUN@medplatf.test" >/dev/null
newrow "amb2$RUN" "amb2$RUN@medplatf.test" >/dev/null
newuser "amb1$RUN" "amb2$RUN@medplatf.test"
check 'email and username on different rows is 409' 409 "$(code "$(token "amb1$RUN")" $USERS/api/patients/me)"

newrow "taken$RUN" "taken$RUN@medplatf.test" >/dev/null
newuser "taken$RUN" "taken$RUN@medplatf.test"
code "$(token "taken$RUN")" $USERS/api/doctors >/dev/null
kc -X DELETE "$KC/admin/realms/medplatf/users/$(curl -s -H "Authorization: Bearer $KC_ADMIN" "$KC/admin/realms/medplatf/users?username=taken$RUN&exact=true" | sed -E 's/^\[\{"id":"([^"]+)".*/\1/')" >/dev/null
newuser "taken$RUN" "taken$RUN@medplatf.test"
check 'row already linked to another identity is 409' 409 "$(code "$(token "taken$RUN")" $USERS/api/patients/me)"

echo '--- expiry (Spring allows 60s of clock skew, so wait past it)'
sleep 65
check 'expired token, user-service' 401 "$(code "$EXPIRED_T" $USERS/api/users)"
check 'expired token, appointment-service' 401 "$(code "$EXPIRED_T" $APPTS/api/appointments)"

echo '--- Keycloak outage'
docker stop medplatf-keycloak >/dev/null
docker restart medplatf-appointment-service >/dev/null
for _ in $(seq 1 30); do
  [ "$(docker inspect -f '{{.State.Health.Status}}' medplatf-appointment-service)" = healthy ] && break
  sleep 2
done
check 'Keycloak unreachable gives 503' 503 "$(code "$ADMIN" $APPTS/api/appointments)"
docker start medplatf-keycloak >/dev/null
for _ in $(seq 1 40); do
  [ "$(docker inspect -f '{{.State.Health.Status}}' medplatf-keycloak)" = healthy ] && break
  sleep 3
done
check 'recovers once Keycloak is back' 200 "$(code "$(token admin1)" $APPTS/api/appointments)"

printf '\n%s passed, %s failed\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
