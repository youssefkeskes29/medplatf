package com.medplatf.userservice.domain.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalTime;

/** The hours one doctor works on one day of the week, in clinic local time. */
@Entity
@Table(name = "doctor_working_hours")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class WorkingHours {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "doctor_id", nullable = false)
    private Long doctorId;

    /** ISO numbering: 1 is Monday, 7 is Sunday. */
    @Column(name = "day_of_week", nullable = false)
    private Integer dayOfWeek;

    @Column(name = "start_time", nullable = false)
    private LocalTime startTime;

    @Column(name = "end_time", nullable = false)
    private LocalTime endTime;
}
