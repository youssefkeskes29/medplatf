package com.medplatf.userservice.api.dto;

import lombok.Builder;
import lombok.Getter;

import java.time.LocalDateTime;

@Getter
@Builder
public class MedicalEntryResponse {
    private Long id;
    private String type;
    private String title;
    private String details;
    private String author;
    private LocalDateTime createdAt;
}
