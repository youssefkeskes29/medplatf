ALTER TABLE users
    ADD COLUMN password VARCHAR(255) NULL;

CREATE TABLE doctors (
                         id BIGINT PRIMARY KEY,
                         license_number VARCHAR(50) NOT NULL UNIQUE,
                         specialization VARCHAR(100),
                         years_of_experience INT,
                         CONSTRAINT fk_doctors_user FOREIGN KEY (id) REFERENCES users(id)
);

CREATE TABLE patients (
                          id BIGINT PRIMARY KEY,
                          date_of_birth DATE,
                          blood_type VARCHAR(5),
                          medical_history VARCHAR(1000),
                          CONSTRAINT fk_patients_user FOREIGN KEY (id) REFERENCES users(id)
);