package com.medplatf.userservice.api.controller;

import com.medplatf.userservice.api.dto.DoctorRegisterRequest;
import com.medplatf.userservice.api.dto.DoctorResponse;
import com.medplatf.userservice.api.dto.WorkingHoursDto;
import com.medplatf.userservice.api.dto.WorkingHoursRequest;
import com.medplatf.userservice.domain.exception.UserNotFoundException;
import com.medplatf.userservice.domain.model.Doctor;
import com.medplatf.userservice.domain.model.WorkingHours;
import com.medplatf.userservice.domain.service.DoctorService;
import com.medplatf.userservice.domain.service.WorkingHoursService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/doctors")
@RequiredArgsConstructor
public class DoctorController {

    private final DoctorService doctorService;
    private final WorkingHoursService workingHoursService;
    private final AccessGuard guard;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public DoctorResponse createDoctor(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody DoctorRegisterRequest request) {

        guard.require(jwt, "/api/doctors", "POST");

        Doctor doctorData = Doctor.builder()
                .licenseNumber(request.getLicenseNumber())
                .specialization(request.getSpecialization())
                .yearsOfExperience(request.getYearsOfExperience())
                .build();

        return convertToDto(doctorService.createDoctor(request.getUserId(), doctorData));
    }

    /**
     * The Casbin object is not the URL: keyMatch would let "/api/doctors/*" cover
     * "/api/doctors/me" for patients too. See casbin/policy.csv.
     */
    @GetMapping("/me")
    public DoctorResponse getOwnProfile(@AuthenticationPrincipal Jwt jwt) {
        guard.require(jwt, "/self/doctor", "GET");

        Doctor doctor = doctorService.getDoctorById(guard.ownUserId(jwt));
        if (doctor == null) {
            throw new UserNotFoundException("No doctor profile is linked to this login.");
        }
        return convertToDto(doctor);
    }

    @GetMapping("/{id}")
    public DoctorResponse getDoctorById(
            @PathVariable Long id,
            @AuthenticationPrincipal Jwt jwt) {

        guard.require(jwt, "/api/doctors/" + id, "GET");

        Doctor doctor = doctorService.getDoctorById(id);
        if (doctor == null) {
            throw new UserNotFoundException("Doctor not found with id: " + id);
        }
        return convertToDto(doctor);
    }

    @GetMapping
    public List<DoctorResponse> getAllDoctors(@AuthenticationPrincipal Jwt jwt) {
        guard.require(jwt, "/api/doctors", "GET");

        return doctorService.getAllDoctors()
                .stream()
                .map(this::convertToDto)
                .toList();
    }

    @GetMapping("/{id}/schedule")
    public List<WorkingHoursDto> getSchedule(
            @PathVariable Long id,
            @AuthenticationPrincipal Jwt jwt) {

        guard.require(jwt, "/api/doctors/" + id, "GET");
        return hoursOf(id);
    }

    @PutMapping("/{id}/schedule")
    public List<WorkingHoursDto> replaceSchedule(
            @PathVariable Long id,
            @Valid @RequestBody WorkingHoursRequest request,
            @AuthenticationPrincipal Jwt jwt) {

        String role = guard.require(jwt, "/api/doctors/" + id, "PUT");
        guard.requireSelfUnlessAdmin(jwt, role, id);

        List<WorkingHours> days = request.getDays().stream()
                .map(day -> WorkingHours.builder()
                        .dayOfWeek(day.getDayOfWeek())
                        .startTime(day.getStartTime())
                        .endTime(day.getEndTime())
                        .build())
                .toList();

        return workingHoursService.replaceHours(id, days).stream().map(this::toDto).toList();
    }

    @PutMapping("/{id}")
    public DoctorResponse updateDoctor(
            @PathVariable Long id,
            @Valid @RequestBody DoctorRegisterRequest request,
            @AuthenticationPrincipal Jwt jwt) {

        String role = guard.require(jwt, "/api/doctors/" + id, "PUT");
        guard.requireSelfUnlessAdmin(jwt, role, id);

        Doctor updatedData = Doctor.builder()
                .licenseNumber(request.getLicenseNumber())
                .specialization(request.getSpecialization())
                .yearsOfExperience(request.getYearsOfExperience())
                .build();

        Doctor doctor = doctorService.updateDoctor(id, updatedData);
        if (doctor == null) {
            throw new UserNotFoundException("Doctor not found with id: " + id);
        }
        return convertToDto(doctor);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteDoctor(
            @PathVariable Long id,
            @AuthenticationPrincipal Jwt jwt) {

        guard.require(jwt, "/api/doctors/" + id, "DELETE");

        if (!doctorService.deleteDoctor(id)) {
            throw new UserNotFoundException("Doctor not found with id: " + id);
        }
    }

    private DoctorResponse convertToDto(Doctor doctor) {
        return DoctorResponse.builder()
                .id(doctor.getId())
                .username(doctor.getUser().getUsername())
                .fullName(doctor.getUser().getFullName())
                .licenseNumber(doctor.getLicenseNumber())
                .specialization(doctor.getSpecialization())
                .yearsOfExperience(doctor.getYearsOfExperience())
                .keycloakId(doctor.getUser().getKeycloakId())
                .workingHours(hoursOf(doctor.getId()))
                .build();
    }

    private List<WorkingHoursDto> hoursOf(Long doctorId) {
        return workingHoursService.getHours(doctorId).stream().map(this::toDto).toList();
    }

    private WorkingHoursDto toDto(WorkingHours day) {
        return WorkingHoursDto.builder()
                .dayOfWeek(day.getDayOfWeek())
                .startTime(day.getStartTime())
                .endTime(day.getEndTime())
                .build();
    }
}
