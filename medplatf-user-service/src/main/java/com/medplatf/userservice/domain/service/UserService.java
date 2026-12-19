package com.medplatf.userservice.domain.service;

import com.medplatf.userservice.domain.model.User;

import java.util.List;

public interface UserService {

    User registerUser(User user);

    User getUserById(Long id);

    User getUserByEmail(String email);

    User getUserByKeycloakId(String keycloakId);

    User updateUser(Long id, User updatedUserData);

    boolean deleteUser(Long id);

    List<User> getAllUsers();

    boolean isUsernameTaken(String username);

    boolean isEmailTaken(String email);

}