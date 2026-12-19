package com.medplatf.userservice.domain.service;

import com.medplatf.userservice.domain.exception.UserNotFoundException;
import com.medplatf.userservice.domain.exception.DuplicateUserException;
import com.medplatf.userservice.domain.model.Doctor;
import com.medplatf.userservice.domain.model.User;
import com.medplatf.userservice.infrastructure.repository.DoctorRepository;
import com.medplatf.userservice.infrastructure.repository.UserRepository;
import com.medplatf.userservice.infrastructure.repository.PatientRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class DoctorServiceImpl implements DoctorService {

    private final DoctorRepository doctorRepository;
    private final UserRepository userRepository;
    private final PatientRepository patientRepository;

    @Override
    public Doctor createDoctor(Long userId, Doctor doctorData) {
        User existingUser = userRepository.findById(userId)
                .orElseThrow(() -> new UserNotFoundException("User not found with id: " + userId));

        if (patientRepository.existsById(userId)) {
            throw new DuplicateUserException("User with id " + userId + " is already registered as a Patient and cannot also be a Doctor.");
        }

        Doctor doctor = Doctor.builder()
                .user(existingUser)
                .licenseNumber(doctorData.getLicenseNumber())
                .specialization(doctorData.getSpecialization())
                .yearsOfExperience(doctorData.getYearsOfExperience())
                .build();

        return doctorRepository.save(doctor);
    }

    @Override
    @Transactional(readOnly = true)
    public Doctor getDoctorById(Long id) {
        return doctorRepository.findById(id).orElse(null);
    }

    @Override
    @Transactional(readOnly = true)
    public List<Doctor> getAllDoctors() {
        return doctorRepository.findAll();
    }

    @Override
    public Doctor updateDoctor(Long id, Doctor updatedDoctorData) {
        Doctor existingDoctor = doctorRepository.findById(id).orElse(null);
        if (existingDoctor == null) {
            return null;
        }

        existingDoctor.setLicenseNumber(updatedDoctorData.getLicenseNumber());
        existingDoctor.setSpecialization(updatedDoctorData.getSpecialization());
        existingDoctor.setYearsOfExperience(updatedDoctorData.getYearsOfExperience());

        return doctorRepository.save(existingDoctor);
    }

    @Override
    public boolean deleteDoctor(Long id) {
        if (!doctorRepository.existsById(id)) {
            return false;
        }
        doctorRepository.deleteById(id);
        return true;
    }
}