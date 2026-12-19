package com.medplatf.userservice.infrastructure.repository;

import com.medplatf.userservice.domain.model.WorkingHours;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface WorkingHoursRepository extends JpaRepository<WorkingHours, Long> {

    List<WorkingHours> findByDoctorIdOrderByDayOfWeek(Long doctorId);

    void deleteByDoctorId(Long doctorId);
}
