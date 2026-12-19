package com.medplatf.userservice.domain.service;

import com.medplatf.userservice.domain.model.Patient;

import java.util.List;

public interface PatientService {

    Patient createPatient(Long userId, Patient patientData);

    Patient getPatientById(Long id);

    List<Patient> getAllPatients();

    Patient updatePatient(Long id, Patient updatedPatientData);

    boolean deletePatient(Long id);
}