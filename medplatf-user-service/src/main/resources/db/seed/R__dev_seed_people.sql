-- DEV ONLY, like V4. Repeatable, so it runs after every versioned migration, including
-- the ones that added the name columns and the working hours table.
-- keycloak_id values equal the fixed user IDs in keycloak/medplatf-realm.json.
INSERT IGNORE INTO users (id, username, email, keycloak_id) VALUES
    (6,  'admin2',   'admin2@medplatf.test',   '66666666-6666-4666-8666-666666666666'),
    (7,  'doctor3',  'doctor3@medplatf.test',  '77777777-7777-4777-8777-777777777777'),
    (8,  'doctor4',  'doctor4@medplatf.test',  '88888888-8888-4888-8888-888888888888'),
    (9,  'doctor5',  'doctor5@medplatf.test',  '99999999-9999-4999-8999-999999999999'),
    (10, 'patient3', 'patient3@medplatf.test', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
    (11, 'patient4', 'patient4@medplatf.test', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
    (12, 'patient5', 'patient5@medplatf.test', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
    (13, 'patient6', 'patient6@medplatf.test', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd');

UPDATE users SET first_name = 'Amira',  last_name = 'Mansour'    WHERE id = 1;
UPDATE users SET first_name = 'Leila',  last_name = 'Ben Salah'  WHERE id = 2;
UPDATE users SET first_name = 'Ahmed',  last_name = 'Ben Ali'    WHERE id = 3;
UPDATE users SET first_name = 'Nadia',  last_name = 'Haddad'     WHERE id = 4;
UPDATE users SET first_name = 'Sami',   last_name = 'Khelifi'    WHERE id = 5;
UPDATE users SET first_name = 'Hichem', last_name = 'Gharbi'     WHERE id = 6;
UPDATE users SET first_name = 'Karim',  last_name = 'Jaziri'     WHERE id = 7;
UPDATE users SET first_name = 'Salma',  last_name = 'Trabelsi'   WHERE id = 8;
UPDATE users SET first_name = 'Mehdi',  last_name = 'Bouazizi'   WHERE id = 9;
UPDATE users SET first_name = 'Fatma',  last_name = 'Dridi'      WHERE id = 10;
UPDATE users SET first_name = 'Omar',   last_name = 'Chebbi'     WHERE id = 11;
UPDATE users SET first_name = 'Ines',   last_name = 'Mejri'      WHERE id = 12;
UPDATE users SET first_name = 'Rania',  last_name = 'Sassi'      WHERE id = 13;

INSERT IGNORE INTO doctors (id, license_number, specialization, years_of_experience) VALUES
    (7, 'TN-DOC-0003', 'Pediatrics', 15),
    (8, 'TN-DOC-0004', 'Dermatology', 6),
    (9, 'TN-DOC-0005', 'Orthopedics', 20);

INSERT IGNORE INTO patients (id, date_of_birth, blood_type, medical_history) VALUES
    (10, '1972-06-18', 'B+',  'Type 2 diabetes, diet controlled.'),
    (11, '2001-02-09', 'O-',  NULL),
    (12, '1996-09-23', 'AB+', 'Seasonal asthma.'),
    (13, '1958-12-01', 'A+',  'High blood pressure.');

-- Monday to Friday for everyone. doctor3 also works Saturday mornings, doctor5 takes Wednesdays off.
INSERT IGNORE INTO doctor_working_hours (doctor_id, day_of_week, start_time, end_time)
SELECT d.id, w.day, '08:00:00', '18:00:00'
FROM doctors d
JOIN (SELECT 1 AS day UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5) w
WHERE NOT (d.id = 9 AND w.day = 3);

INSERT IGNORE INTO doctor_working_hours (doctor_id, day_of_week, start_time, end_time)
VALUES (7, 6, '09:00:00', '13:00:00');

INSERT INTO medical_entries (patient_id, type, title, details, author)
SELECT 3, 'ALLERGY', 'Pollen', 'Mild, seasonal. Antihistamines work well.', 'Dr Leila Ben Salah'
WHERE NOT EXISTS (SELECT 1 FROM medical_entries WHERE patient_id = 3);
INSERT INTO medical_entries (patient_id, type, title, details, author)
SELECT 5, 'ALLERGY', 'Penicillin', 'Rash after a course in 2019. Avoid.', 'Dr Nadia Haddad'
WHERE NOT EXISTS (SELECT 1 FROM medical_entries WHERE patient_id = 5);
INSERT INTO medical_entries (patient_id, type, title, details, author)
SELECT 10, 'CONDITION', 'Type 2 diabetes', 'Diagnosed 2018. HbA1c reviewed every 6 months.', 'Dr Leila Ben Salah'
WHERE NOT EXISTS (SELECT 1 FROM medical_entries WHERE patient_id = 10);
INSERT INTO medical_entries (patient_id, type, title, details, author)
SELECT 13, 'MEDICATION', 'Amlodipine 5 mg', 'Once a day, in the morning.', 'Dr Nadia Haddad'
WHERE NOT EXISTS (SELECT 1 FROM medical_entries WHERE patient_id = 13);
