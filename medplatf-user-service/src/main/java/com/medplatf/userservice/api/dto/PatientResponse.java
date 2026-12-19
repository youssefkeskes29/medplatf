package com.medplatf.userservice.api.dto;

import lombok.*;
import java.time.LocalDate;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PatientResponse {
    private Long id;
    private String username;
    private String fullName;
    private LocalDate dateOfBirth;
    private String bloodType;
    private String medicalHistory;
    private String keycloakId;
}