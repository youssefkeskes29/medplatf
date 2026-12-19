# MedPlatf

A clinic platform for administrators, doctors and patients: accounts, patient files,
doctor working hours and appointment booking, behind Keycloak sign-in and role-based
access.

> Demo project. Not for production use and not for real patient data.

![Sign-in page](docs/screenshots/login.png)

## Features

**Patient**
- Book, reschedule and cancel appointments from a slot picker that only offers free times inside the doctor's working hours.
- See upcoming and past visits as a list or a week calendar.
- Read their own medical file and edit their profile.

**Doctor**
- Personal schedule, with consultation notes on each visit.
- Browse patients and read their files, and add entries (allergies, conditions, medication).
- Set their weekly working hours.

**Administrator**
- Manage accounts, doctors and patients.
- See every appointment, plus clinic insights such as weekly volume and cancellation rate.

**Everyone**: light and dark mode, readable error messages, a clear prompt when the session expires, and an accessible, responsive interface.

## Screenshots

| | |
| --- | --- |
| ![Patient appointments](docs/screenshots/patient-appointments.png) | ![Doctor overview](docs/screenshots/doctor-overview.png) |
| ![Admin overview](docs/screenshots/admin-overview.png) | ![Admin accounts](docs/screenshots/admin-accounts.png) |

## Architecture

```mermaid
flowchart LR
    B[Browser]
    subgraph Docker
      N["nginx (frontend)<br/>SPA + /api proxy<br/>adds X-API-Key"]
      U["user-service<br/>Spring Boot"]
      A["appointment-service<br/>Flask + gunicorn"]
      K[Keycloak]
      M[(MySQL)]
    end
    B -- ":3000 same-origin /api" --> N
    B -- ":8080 login, PKCE" --> K
    N --> U
    N --> A
    A -- "looks up doctor and patient" --> U
    U --> M
    A --> M
    U -- "JWKS, internal URL" --> K
    A -- "JWKS, internal URL" --> K
```

The browser only ever calls same-origin `/api/...`. nginx (or the Vite proxy in
development) adds `X-API-Key` on the way through, so the key never reaches the browser
and no CORS is needed. Both backends require that key plus a Keycloak JWT.

| Path | Goes to |
| --- | --- |
| `/api/users`, `/api/doctors`, `/api/patients` | user-service |
| `/api/appointments` | appointment-service |
| everything else | the single-page app |

## Quick start

Needs Docker with Compose.

```bash
cp .env.example .env
docker compose up --build
```

The `.env` file is optional in development, because every variable has a dev default.
The first start takes a few minutes. Then open <http://localhost:3000>.

| Service | URL |
| --- | --- |
| Web app | http://localhost:3000 |
| Keycloak | http://localhost:8080 |
| user-service Swagger | http://localhost:8081/swagger-ui.html |
| appointment-service Swagger | http://localhost:5000/apidocs/ |

If a port is taken, set `FRONTEND_PORT`, `KEYCLOAK_PORT`, `USER_SERVICE_PORT`,
`APPOINTMENT_SERVICE_PORT` or `MYSQL_PORT` in `.env`. After changing `KEYCLOAK_PORT`, also
set `KEYCLOAK_PUBLIC_URL` to match. The frontend origin must be listed in the redirect URIs
of `keycloak/medplatf-realm.json` (`localhost:3000`, `3010` and `5173` already are).

**These credentials are for local development only.** The compose file, `.env.example`
and the realm ship with well-known defaults (`dev-admin-password`, `dev-db-password`,
`dev-api-key`, the demo accounts below). Change every one of them in any real deployment.
The Keycloak admin console at http://localhost:8080 uses `admin` / `dev-admin-password`.

The stack starts with no appointments. To fill the dashboard and calendar with about four
months of sample visits:

```bash
bash scripts/seed-demo.sh
```

## Development setup

Run the backends in Docker and the frontend with hot reload:

```bash
docker compose up -d --build
cd medplatf-frontend
cp .env.example .env.local
npm ci
npm run dev          # http://localhost:5173, proxies /api to the backends
```

`npm run dev:demo` runs the frontend alone against an in-memory API with a role switcher, no
backend needed. The dev proxy expects the default ports above.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `MYSQL_ROOT_PASSWORD` | `dev-root-password` | MySQL root password |
| `DB_USERNAME`, `DB_PASSWORD` | `medplatf`, `dev-db-password` | Application database account |
| `API_KEY` | `dev-api-key` | Shared key nginx adds as `X-API-Key`; both backends require it |
| `KEYCLOAK_ADMIN`, `KEYCLOAK_ADMIN_PASSWORD` | `admin`, `dev-admin-password` | Keycloak bootstrap admin |
| `KEYCLOAK_PUBLIC_URL` | `http://localhost:8080` | URL browsers use for Keycloak; baked into the frontend image |
| `LOG_LEVEL_SECURITY`, `LOG_LEVEL_APP` | `INFO` | user-service log levels |
| `FRONTEND_PORT` | `3000` | Host port of the web app |
| `KEYCLOAK_PORT` | `8080` | Host port of Keycloak |
| `USER_SERVICE_PORT` | `8081` | Host port of user-service |
| `APPOINTMENT_SERVICE_PORT` | `5000` | Host port of appointment-service |
| `MYSQL_PORT` | `3307` | Host port of MySQL |

`docker-compose.prod.yml` has no defaults and refuses to start without every secret.

## Roles and demo accounts

Three roles: `ADMIN`, `DOCTOR`, `PATIENT`. What each can do is listed in
[docs/use-cases.md](docs/use-cases.md). The demo accounts exist in the development realm
only. Each starts with the temporary password `Passw0rd!`, and the first sign-in asks you to
choose a new password, so no shared password stays in use.

| Login | Name | Role | Details |
| --- | --- | --- | --- |
| `admin1` | Amira Mansour | ADMIN | |
| `admin2` | Hichem Gharbi | ADMIN | |
| `doctor1` | Dr Leila Ben Salah | DOCTOR | General medicine |
| `doctor2` | Dr Nadia Haddad | DOCTOR | Cardiology |
| `doctor3` | Dr Karim Jaziri | DOCTOR | Pediatrics, also Saturday mornings |
| `doctor4` | Dr Salma Trabelsi | DOCTOR | Dermatology |
| `doctor5` | Dr Mehdi Bouazizi | DOCTOR | Orthopedics, not on Wednesdays |
| `patient1` | Ahmed Ben Ali | PATIENT | Pollen allergy |
| `patient2` | Sami Khelifi | PATIENT | Penicillin allergy |
| `patient3` | Fatma Dridi | PATIENT | Type 2 diabetes |
| `patient4` | Omar Chebbi | PATIENT | |
| `patient5` | Ines Mejri | PATIENT | Seasonal asthma |
| `patient6` | Rania Sassi | PATIENT | High blood pressure |

The stack starts with no appointments. To fill the dashboard and calendar with about four
months of sample visits:

```bash
bash scripts/seed-demo.sh
```

For Postman or scripts, the dev-only client `medplatf-api-tests` allows the password grant.
It only works for an account whose password has already been changed once through the
sign-in page (a temporary password is refused). Use the password you chose:

```bash
curl -s http://localhost:8080/realms/medplatf/protocol/openid-connect/token -d grant_type=password -d client_id=medplatf-api-tests -d username=admin1 -d 'password=<your new password>'
```

## Project layout

| Path | Contents |
| --- | --- |
| `medplatf-frontend/` | React, TypeScript, Vite and Tailwind single-page app, served by nginx |
| `medplatf-user-service/` | Spring Boot: accounts, doctors, patients, patient files, working hours |
| `medplatf-appointment-service/` | Flask: appointments, availability, consultation notes |
| `keycloak/` | Realm exports (dev and prod) and the custom sign-in theme |
| `openapi/` | OpenAPI specs of both services |
| `mysql-init/` | Database and account creation, run once on an empty volume |
| `ansible/` | Deployment playbook |
| `scripts/` | Demo data seeding and live API checks |
| `docs/` | Use cases and screenshots |

## How Keycloak is linked

**Provisioning.** `keycloak/medplatf-realm.json` is imported at start-up and holds the
realm, roles, clients, audience mapper and the dev users with fixed IDs. The sign-in page
is the custom theme in `keycloak/themes/medplatf`, based on Keycloak 25's own templates.
`keycloak/prod/medplatf-realm.json` is the production version, with no dev users and no
password-grant client. Import skips a realm that already exists, so later edits to these
files do not reach an existing Keycloak volume.

**Issuer.** The browser reaches Keycloak at a public URL, and containers reach it as
`keycloak:8080`. Keycloak runs with `KC_HOSTNAME=<public URL>` and
`KC_HOSTNAME_BACKCHANNEL_DYNAMIC=true`, so tokens always carry the public issuer while
internal requests stay internal. Each backend checks `iss` against `KEYCLOAK_ISSUER`
(public) and fetches signing keys from `KEYCLOAK_INTERNAL_URL`. Neither calls Keycloak at
start-up. Keycloak 25 needs `KC_HOSTNAME`: it ignores the older `KC_HOSTNAME_URL`.

**Identity to profile.** On a caller's first authenticated request, user-service links
the JWT `sub` to a `users` row:

1. A row already holding that `sub` is used as it is.
2. Otherwise it looks for a row by email, if Keycloak marks the email verified, and by
   `preferred_username`.
3. If the two point at different rows, or the matching row is linked to someone else,
   the request gets a 409.
4. No match is fine: an administrator needs no profile.

Unverified emails are ignored because users can edit their own email in the Keycloak
account console, which could otherwise claim somebody else's row.

**Ownership.** Appointments store the doctor's and patient's Keycloak IDs when booked.
An admin sees everything, and a doctor or patient only their own. Booking is refused with
a 409 if the doctor or patient has never signed in, because the appointment could not
then be assigned to them.

**Adding a real person.** Create the account in the app, add a doctor or patient profile,
and create a Keycloak user with the same username or a verified email and the matching
role. They link on first sign-in. In production, create the first admin in the Keycloak
console: an ADMIN role is enough and needs no account row.

## Tests

| Suite | Command | Needs |
| --- | --- | --- |
| Frontend unit and component | `npm test` in `medplatf-frontend` | Node |
| Frontend accessibility (axe, demo build) | `npx playwright test --project=demo` | Node, Chromium |
| Browser flows through real Keycloak | `npx playwright test --project=real` | running stack |
| appointment-service | `docker build --target test medplatf-appointment-service` | Docker |
| user-service | see below | Docker |
| Live API checks | `bash scripts/verify-api.sh` | running stack |

user-service tests start a real MySQL with Testcontainers. On Linux or CI:

```bash
cd medplatf-user-service && ./gradlew test
```

If the project path contains non-ASCII characters on Windows, Gradle's test worker cannot
find the test classes. Run it in a container instead, from `medplatf-user-service`:

```bash
docker run --rm -v "$PWD:/src" -v medplatf-gradle-cache:/root/.gradle -v //var/run/docker.sock:/var/run/docker.sock -e TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal -e TESTCONTAINERS_RYUK_DISABLED=true -w /src eclipse-temurin:21-jdk sh gradlew --no-daemon test
```

The frontend also has a demo mode with an in-memory API and a role switcher, needing no
backend: `npm run dev:demo`.

## Deployment

`.gitlab-ci.yml` tests all three services, builds images, and on `develop` deploys to a
server with Ansible and runs smoke tests. `.github/workflows/ci.yml` runs the tests and a
full-stack check, and publishes images to GHCR.

The deploy job needs these CI/CD variables, all masked where they hold secrets:
`DEPLOY_ENABLED=true`, `VM_IP`, `VM_USER`, `PUBLIC_KEYCLOAK_URL`, `MYSQL_ROOT_PASSWORD`,
`DB_USERNAME`, `DB_PASSWORD`, `API_KEY`, `KEYCLOAK_ADMIN_PASSWORD`, `DEPLOY_REGISTRY_USER`
and `DEPLOY_REGISTRY_PASSWORD`. The playbook reads them from the environment, and
`ansible/inventory.example` shows the inventory format. Nothing secret is stored in the repo.

Before deploying, add your server's origin (for example `http://<server-ip>:3000/*`) to
the redirect URIs in `keycloak/prod/medplatf-realm.json`, and create the first admin in the
Keycloak console: an `ADMIN` role is enough and needs no account row.

**Changing a password on an existing deployment needs more than the variable.** The MySQL
init script and Keycloak bootstrap only run on an empty volume, so also change it in the
running system with `ALTER USER`, or in the Keycloak console.

## Known limitations

- Keycloak runs in `start-dev` mode with its embedded database. That is fine for the lab
  VM, but not for the internet.
- Everything is plain HTTP, so tokens and passwords cross the network unencrypted. Put a
  TLS proxy in front before any real use. On plain HTTP the frontend supplies its own
  SHA-256 for PKCE, because browsers hide `crypto.subtle` there.
- The server's address is a Keycloak redirect URI in `keycloak/prod/medplatf-realm.json`, and
  the public Keycloak URL is built into the frontend image. Changing either needs a realm
  change and a rebuild.
- Appointments booked before the Keycloak ID columns existed have no owner, so only an
  admin sees them.
- The dev seed takes Flyway version 4, which real migrations skip. The next real migration is V7.
- Slots are a fixed 30 minutes. Appointment types do not change the length, because variable lengths would need overlap checks that the unique index cannot guarantee under races.
- Working hours are in clinic time (`CLINIC_TIMEZONE`, default `Africa/Tunis`), and the slot picker shows times in the browser's time zone. The two must match.
- Any doctor can read any patient's file. Access is by role, not by treatment relationship.

## Author

Youssef Keskes
