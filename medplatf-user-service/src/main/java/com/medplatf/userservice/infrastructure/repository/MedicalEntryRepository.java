package com.medplatf.userservice.infrastructure.repository;

import com.medplatf.userservice.domain.model.MedicalEntry;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface MedicalEntryRepository extends JpaRepository<MedicalEntry, Long> {

    List<MedicalEntry> findByPatientIdOrderByCreatedAtDescIdDesc(Long patientId);

    Optional<MedicalEntry> findByIdAndPatientId(Long id, Long patientId);
}
