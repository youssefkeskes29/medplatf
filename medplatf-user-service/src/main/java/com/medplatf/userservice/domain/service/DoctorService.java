package com.medplatf.userservice.domain.service;

import com.medplatf.userservice.domain.model.Doctor;

import java.util.List;

public interface DoctorService {

    Doctor createDoctor(Long userId, Doctor doctorData);

    Doctor getDoctorById(Long id);

    List<Doctor> getAllDoctors();

    Doctor updateDoctor(Long id, Doctor updatedDoctorData);

    boolean deleteDoctor(Long id);
}