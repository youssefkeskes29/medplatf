package com.medplatf.userservice.api.controller;

import com.medplatf.userservice.api.dto.PatientRegisterRequest;
import com.medplatf.userservice.api.dto.PatientResponse;
import com.medplatf.userservice.domain.exception.UserNotFoundException;
import com.medplatf.userservice.domain.model.Patient;
import com.medplatf.userservice.domain.service.PatientService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/patients")
@RequiredArgsConstructor
public class PatientController {

    private static final String PATIENT = "PATIENT";

    private final PatientService patientService;
    private final AccessGuard guard;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public PatientResponse createPatient(
            @Valid @RequestBody PatientRegisterRequest request,
            @AuthenticationPrincipal Jwt jwt) {

        guard.require(jwt, "/api/patients", "POST");

        Patient patientData = Patient.builder()
                .dateOfBirth(request.getDateOfBirth())
                .bloodType(request.getBloodType())
                .medicalHistory(request.getMedicalHistory())
                .build();

        return convertToDto(patientService.createPatient(request.getUserId(), patientData));
    }

    @GetMapping
    public List<PatientResponse> getAllPatients(@AuthenticationPrincipal Jwt jwt) {
        guard.require(jwt, "/api/patients", "GET");

        return patientService.getAllPatients()
                .stream()
                .map(this::convertToDto)
                .toList();
    }

    /**
     * The Casbin object is not the URL: keyMatch would let "/api/patients/*" cover
     * "/api/patients/me" for doctors too. See casbin/policy.csv.
     */
    @GetMapping("/me")
    public PatientResponse getOwnProfile(@AuthenticationPrincipal Jwt jwt) {
        guard.require(jwt, "/self/patient", "GET");

        Patient patient = patientService.getPatientById(guard.ownUserId(jwt));
        if (patient == null) {
            throw new UserNotFoundException("No patient profile is linked to this login.");
        }
        return convertToDto(patient);
    }

    @GetMapping("/{id}")
    public PatientResponse getPatientById(
            @PathVariable Long id,
            @AuthenticationPrincipal Jwt jwt) {

        String role = guard.require(jwt, "/api/patients/" + id, "GET");
        if (PATIENT.equals(role)) {
            guard.requireSelfUnlessAdmin(jwt, role, id);
        }

        Patient patient = patientService.getPatientById(id);
        if (patient == null) {
            throw new UserNotFoundException("Patient not found with id: " + id);
        }
        return convertToDto(patient);
    }

    @PutMapping("/{id}")
    public PatientResponse updatePatient(
            @PathVariable Long id,
            @Valid @RequestBody PatientRegisterRequest request,
            @AuthenticationPrincipal Jwt jwt) {

        String role = guard.require(jwt, "/api/patients/" + id, "PUT");
        guard.requireSelfUnlessAdmin(jwt, role, id);

        Patient updatedData = Patient.builder()
                .dateOfBirth(request.getDateOfBirth())
                .bloodType(request.getBloodType())
                .medicalHistory(request.getMedicalHistory())
                .build();

        Patient patient = patientService.updatePatient(id, updatedData);
        if (patient == null) {
            throw new UserNotFoundException("Patient not found with id: " + id);
        }
        return convertToDto(patient);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deletePatient(
            @PathVariable Long id,
            @AuthenticationPrincipal Jwt jwt) {

        guard.require(jwt, "/api/patients/" + id, "DELETE");

        if (!patientService.deletePatient(id)) {
            throw new UserNotFoundException("Patient not found with id: " + id);
        }
    }

    private PatientResponse convertToDto(Patient patient) {
        return PatientResponse.builder()
                .id(patient.getId())
                .username(patient.getUser().getUsername())
                .fullName(patient.getUser().getFullName())
                .dateOfBirth(patient.getDateOfBirth())
                .bloodType(patient.getBloodType())
                .medicalHistory(patient.getMedicalHistory())
                .keycloakId(patient.getUser().getKeycloakId())
                .build();
    }
}
