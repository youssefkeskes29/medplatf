package com.medplatf.userservice.api.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

@Getter
@Setter
public class WorkingHoursRequest {

    @NotNull(message = "Days are required")
    private List<@Valid WorkingHoursDto> days;
}
