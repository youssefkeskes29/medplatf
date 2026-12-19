package com.medplatf.userservice.api.dto;

import lombok.*;

import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DoctorResponse {
    private Long id;
    private String username;
    private String fullName;
    private String licenseNumber;
    private String specialization;
    private Integer yearsOfExperience;
    private String keycloakId;
    private List<WorkingHoursDto> workingHours;
}