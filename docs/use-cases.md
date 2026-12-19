# Use cases

What each role can do, and where each case is tested. "API" is `scripts/verify-api.sh`,
"Browser" is `medplatf-frontend/e2e/real.spec.ts`, and "Unit" is the service's own test
suite. The servers enforce every rule; the UI only decides what to offer.

## Everyone

| # | Use case | Tested in |
| --- | --- | --- |
| E1 | Sign in through the clinic login page, with a clear message on a wrong password | Browser |
| E2 | See a personal overview: greeting, counts, upcoming schedule by day | Browser |
| E3 | Be told when the session has ended, and choose when to sign in again | Browser |
| E4 | See a readable message on a page the role cannot open | Browser |
| E5 | Switch between light and dark mode, and have it remembered | Browser, Unit |
| E6 | View appointments as a list or a week calendar | Browser, Unit |

## Patient

| # | Use case | Rules | Tested in |
| --- | --- | --- | --- |
| P1 | Book an appointment for themselves | Picks a doctor, then a free time. Never asked for an ID | API, Browser |
| P2 | See which times are free | Taken times are shown without saying who took them | API, Browser, Unit |
| P3 | Reschedule their own appointment | Scheduled appointments only, to a free future time | API, Browser, Unit |
| P4 | Cancel their own appointment | Frees the slot and keeps the history | API, Browser, Unit |
| P5 | Delete their own appointment | Removes it completely | Unit |
| P6 | Read the doctor's consultation notes | Their own appointments only | Browser, Unit |
| P7 | View and update their own profile | Date of birth, blood type, medical history | API, Browser |
| P8 | Browse the doctors | Read-only | Browser |
| P9 | Never see another patient's data | List is filtered, item routes answer 403 | API, Unit |
| P10 | Read their own medical file | Read-only | API, Browser, Unit |
| P11 | Find a doctor by specialty, and only book inside their working hours | Refused by the server too | API, Browser, Unit |

## Doctor

| # | Use case | Rules | Tested in |
| --- | --- | --- | --- |
| D1 | See their own schedule | Only appointments where they are the doctor | API, Browser |
| D2 | Change the status of their own appointment | Scheduled, completed or cancelled | API, Browser |
| D3 | Write consultation notes | Their own appointments. The patient can read them | API, Browser, Unit |
| D4 | Reschedule their own appointment | Same rules as P3 | Unit |
| D5 | Consult patient records | Read-only | Browser |
| D6 | View and update their own profile | Licence, specialisation, experience | Unit |
| D7 | Set their weekly working hours | Their own only. Patients can then only book inside them | API, Browser, Unit |
| D8 | Keep a patient's medical file | Allergies, conditions, medications, vaccinations, notes, signed with their name | API, Browser, Unit |

## Administrator

| # | Use case | Rules | Tested in |
| --- | --- | --- | --- |
| A1 | Manage accounts | Create, edit, delete. Refused with a clear message while a profile exists | Browser |
| A2 | Manage patients and doctors | Create from an account, edit, delete | Browser |
| A3 | See and manage every appointment | Book for anyone, change status, reschedule, delete | API, Unit |
| A4 | Be protected from double-booking | Same doctor and time gives 409, even when two requests race | API, Unit |
| A5 | See clinic activity | Appointments per week, status, cancellation rate, busiest doctors | Browser, Unit |
