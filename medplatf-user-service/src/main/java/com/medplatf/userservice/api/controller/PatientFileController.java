package com.medplatf.userservice.api.controller;

import com.medplatf.userservice.api.dto.MedicalEntryRequest;
import com.medplatf.userservice.api.dto.MedicalEntryResponse;
import com.medplatf.userservice.domain.model.MedicalEntry;
import com.medplatf.userservice.domain.service.PatientFileService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * A patient's medical file. The Casbin objects are not URLs, for the same reason as the
 * /me endpoints: keyMatch would let "/api/patients/*" rules decide who may write here.
 */
@RestController
@RequestMapping("/api/patients/{patientId}/file")
@RequiredArgsConstructor
public class PatientFileController {

    private static final String PATIENT = "PATIENT";

    private final PatientFileService fileService;
    private final AccessGuard guard;

    @GetMapping
    public List<MedicalEntryResponse> getFile(
            @PathVariable Long patientId,
            @AuthenticationPrincipal Jwt jwt) {

        String role = guard.require(jwt, "/file", "GET");
        if (PATIENT.equals(role)) {
            guard.requireSelfUnlessAdmin(jwt, role, patientId);
        }

        return fileService.getEntries(patientId).stream().map(this::toDto).toList();
    }

    @PostMapping("/entries")
    @ResponseStatus(HttpStatus.CREATED)
    public MedicalEntryResponse addEntry(
            @PathVariable Long patientId,
            @Valid @RequestBody MedicalEntryRequest request,
            @AuthenticationPrincipal Jwt jwt) {

        String role = guard.require(jwt, "/file/entries", "POST");

        MedicalEntry entry = MedicalEntry.builder()
                .type(request.getType())
                .title(request.getTitle().trim())
                .details(request.getDetails())
                .author(authorName(jwt, role))
                .build();

        return toDto(fileService.addEntry(patientId, entry));
    }

    @DeleteMapping("/entries/{entryId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeEntry(
            @PathVariable Long patientId,
            @PathVariable Long entryId,
            @AuthenticationPrincipal Jwt jwt) {

        guard.require(jwt, "/file/entries", "DELETE");
        fileService.removeEntry(patientId, entryId);
    }

    private String authorName(Jwt jwt, String role) {
        String name = jwt.getClaimAsString("name");
        String author = name != null && !name.isBlank() ? name : jwt.getClaimAsString("preferred_username");
        return "DOCTOR".equals(role) ? "Dr " + author : author;
    }

    private MedicalEntryResponse toDto(MedicalEntry entry) {
        return MedicalEntryResponse.builder()
                .id(entry.getId())
                .type(entry.getType())
                .title(entry.getTitle())
                .details(entry.getDetails())
                .author(entry.getAuthor())
                .createdAt(entry.getCreatedAt())
                .build();
    }
}
