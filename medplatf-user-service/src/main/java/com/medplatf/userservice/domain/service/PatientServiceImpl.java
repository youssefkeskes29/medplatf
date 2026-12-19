package com.medplatf.userservice.domain.service;

import com.medplatf.userservice.domain.exception.UserNotFoundException;
import com.medplatf.userservice.domain.exception.DuplicateUserException;
import com.medplatf.userservice.domain.model.Patient;
import com.medplatf.userservice.domain.model.User;
import com.medplatf.userservice.infrastructure.repository.PatientRepository;
import com.medplatf.userservice.infrastructure.repository.UserRepository;
import com.medplatf.userservice.infrastructure.repository.DoctorRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class PatientServiceImpl implements PatientService {

    private final PatientRepository patientRepository;
    private final DoctorRepository doctorRepository;
    private final UserRepository userRepository;

    @Override
    public Patient createPatient(Long userId, Patient patientData) {
        User existingUser = userRepository.findById(userId)
                .orElseThrow(() -> new UserNotFoundException("User not found with id: " + userId));
        if (doctorRepository.existsById(userId)) {
            throw new DuplicateUserException("User with id " + userId + " is already registered as a Doctor and cannot also be a Patient.");
        }
        Patient patient = Patient.builder()
                .user(existingUser)
                .dateOfBirth(patientData.getDateOfBirth())
                .bloodType(patientData.getBloodType())
                .medicalHistory(patientData.getMedicalHistory())
                .build();

        return patientRepository.save(patient);
    }

    @Override
    @Transactional(readOnly = true)
    public Patient getPatientById(Long id) {
        return patientRepository.findById(id).orElse(null);
    }

    @Override
    @Transactional(readOnly = true)
    public List<Patient> getAllPatients() {
        return patientRepository.findAll();
    }

    @Override
    public Patient updatePatient(Long id, Patient updatedPatientData) {
        Patient existingPatient = patientRepository.findById(id).orElse(null);
        if (existingPatient == null) {
            return null;
        }

        existingPatient.setDateOfBirth(updatedPatientData.getDateOfBirth());
        existingPatient.setBloodType(updatedPatientData.getBloodType());
        existingPatient.setMedicalHistory(updatedPatientData.getMedicalHistory());

        return patientRepository.save(existingPatient);
    }

    @Override
    public boolean deletePatient(Long id) {
        if (!patientRepository.existsById(id)) {
            return false;
        }
        patientRepository.deleteById(id);
        return true;
    }
}