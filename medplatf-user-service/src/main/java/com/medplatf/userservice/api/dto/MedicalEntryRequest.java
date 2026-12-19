package com.medplatf.userservice.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class MedicalEntryRequest {

    @NotBlank(message = "Type is required")
    @Pattern(regexp = "ALLERGY|CONDITION|MEDICATION|VACCINATION|NOTE", message = "Type is not valid")
    private String type;

    @NotBlank(message = "Title is required")
    @Size(max = 150, message = "Title must be at most 150 characters")
    private String title;

    @Size(max = 1000, message = "Details must be at most 1000 characters")
    private String details;
}
