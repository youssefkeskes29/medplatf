package com.medplatf.userservice.infrastructure.repository;

import com.medplatf.userservice.domain.model.Patient;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PatientRepository extends JpaRepository<Patient, Long> {
}