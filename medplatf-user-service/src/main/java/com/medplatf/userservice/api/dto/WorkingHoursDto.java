package com.medplatf.userservice.api.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.*;

import java.time.LocalTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class WorkingHoursDto {

    @NotNull(message = "Day is required")
    @Min(value = 1, message = "Day must be between 1 and 7")
    @Max(value = 7, message = "Day must be between 1 and 7")
    private Integer dayOfWeek;

    @NotNull(message = "Start time is required")
    private LocalTime startTime;

    @NotNull(message = "End time is required")
    private LocalTime endTime;

    @JsonIgnore
    @AssertTrue(message = "The day must end after it starts")
    public boolean isOrdered() {
        return startTime == null || endTime == null || startTime.isBefore(endTime);
    }
}
