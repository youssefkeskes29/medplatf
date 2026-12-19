package com.medplatf.userservice.domain.service;

import com.medplatf.userservice.domain.exception.UserNotFoundException;
import com.medplatf.userservice.domain.model.MedicalEntry;
import com.medplatf.userservice.infrastructure.repository.MedicalEntryRepository;
import com.medplatf.userservice.infrastructure.repository.PatientRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class PatientFileService {

    private final PatientRepository patientRepository;
    private final MedicalEntryRepository entryRepository;

    @Transactional(readOnly = true)
    public List<MedicalEntry> getEntries(Long patientId) {
        requirePatient(patientId);
        return entryRepository.findByPatientIdOrderByCreatedAtDescIdDesc(patientId);
    }

    public MedicalEntry addEntry(Long patientId, MedicalEntry entry) {
        requirePatient(patientId);
        entry.setPatientId(patientId);
        return entryRepository.save(entry);
    }

    public void removeEntry(Long patientId, Long entryId) {
        MedicalEntry entry = entryRepository.findByIdAndPatientId(entryId, patientId)
                .orElseThrow(() -> new UserNotFoundException("Entry not found with id: " + entryId));
        entryRepository.delete(entry);
    }

    private void requirePatient(Long patientId) {
        if (!patientRepository.existsById(patientId)) {
            throw new UserNotFoundException("Patient not found with id: " + patientId);
        }
    }
}
