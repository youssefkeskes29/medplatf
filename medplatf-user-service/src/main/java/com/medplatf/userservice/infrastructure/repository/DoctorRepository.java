package com.medplatf.userservice.infrastructure.repository;

import com.medplatf.userservice.domain.model.Doctor;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DoctorRepository extends JpaRepository<Doctor, Long> {

    Doctor findByLicenseNumber(String licenseNumber);
}