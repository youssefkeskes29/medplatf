-- DEV ONLY. Loaded only when SPRING_FLYWAY_LOCATIONS includes classpath:db/seed
-- (docker-compose.yml). Never set that in production.
-- keycloak_id values equal the fixed user IDs in keycloak/medplatf-realm.json.
INSERT INTO users (id, username, email, keycloak_id) VALUES
    (1, 'admin1',   'admin1@medplatf.test',   '11111111-1111-4111-8111-111111111111'),
    (2, 'doctor1',  'doctor1@medplatf.test',  '22222222-2222-4222-8222-222222222222'),
    (3, 'patient1', 'patient1@medplatf.test', '33333333-3333-4333-8333-333333333333'),
    (4, 'doctor2',  'doctor2@medplatf.test',  '44444444-4444-4444-8444-444444444444'),
    (5, 'patient2', 'patient2@medplatf.test', '55555555-5555-4555-8555-555555555555');

INSERT INTO doctors (id, license_number, specialization, years_of_experience) VALUES
    (2, 'TN-DOC-0001', 'General medicine', 12),
    (4, 'TN-DOC-0002', 'Cardiology', 8);

INSERT INTO patients (id, date_of_birth, blood_type, medical_history) VALUES
    (3, '1990-04-12', 'O+', 'No known allergies.'),
    (5, '1985-11-30', 'A-', 'Penicillin allergy.');
