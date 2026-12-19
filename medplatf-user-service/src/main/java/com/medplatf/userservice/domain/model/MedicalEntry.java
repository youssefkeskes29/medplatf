package com.medplatf.userservice.domain.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** One line of a patient's medical file: an allergy, a condition, a medication and so on. */
@Entity
@Table(name = "medical_entries")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MedicalEntry {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "patient_id", nullable = false)
    private Long patientId;

    @Column(nullable = false, length = 20)
    private String type;

    @Column(nullable = false, length = 150)
    private String title;

    @Column(length = 1000)
    private String details;

    @Column(nullable = false, length = 120)
    private String author;

    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        this.createdAt = LocalDateTime.now();
    }
}
