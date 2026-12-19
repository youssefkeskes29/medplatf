package com.medplatf.userservice.domain.service;

import com.medplatf.userservice.domain.exception.UserNotFoundException;
import com.medplatf.userservice.domain.model.WorkingHours;
import com.medplatf.userservice.infrastructure.repository.DoctorRepository;
import com.medplatf.userservice.infrastructure.repository.WorkingHoursRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class WorkingHoursService {

    private final DoctorRepository doctorRepository;
    private final WorkingHoursRepository repository;

    @Transactional(readOnly = true)
    public List<WorkingHours> getHours(Long doctorId) {
        return repository.findByDoctorIdOrderByDayOfWeek(doctorId);
    }

    /** Replaces the whole week. An empty list means no fixed hours are set. */
    public List<WorkingHours> replaceHours(Long doctorId, List<WorkingHours> hours) {
        if (!doctorRepository.existsById(doctorId)) {
            throw new UserNotFoundException("Doctor not found with id: " + doctorId);
        }
        repository.deleteByDoctorId(doctorId);
        repository.flush();
        hours.forEach(day -> day.setDoctorId(doctorId));
        return repository.saveAll(hours);
    }
}
