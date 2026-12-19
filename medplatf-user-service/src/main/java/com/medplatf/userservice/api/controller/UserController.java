package com.medplatf.userservice.api.controller;

import com.medplatf.userservice.api.dto.UserRegisterRequest;
import com.medplatf.userservice.api.dto.UserResponse;
import com.medplatf.userservice.domain.exception.UserNotFoundException;
import com.medplatf.userservice.domain.model.User;
import com.medplatf.userservice.domain.service.UserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;
    private final AccessGuard guard;

    @PostMapping
    public UserResponse registerUser(
            @Valid @RequestBody UserRegisterRequest request,
            @AuthenticationPrincipal Jwt jwt) {

        guard.require(jwt, "/api/users", "POST");

        User user = User.builder()
                .username(request.getUsername())
                .email(request.getEmail())
                .firstName(request.getFirstName())
                .lastName(request.getLastName())
                .build();

        return convertToDto(userService.registerUser(user));
    }

    @GetMapping
    public List<UserResponse> getAllUsers(@AuthenticationPrincipal Jwt jwt) {
        guard.require(jwt, "/api/users", "GET");

        return userService.getAllUsers()
                .stream()
                .map(this::convertToDto)
                .toList();
    }

    @GetMapping("/{id}")
    public UserResponse getUserById(
            @PathVariable Long id,
            @AuthenticationPrincipal Jwt jwt) {

        String role = guard.require(jwt, "/api/users/" + id, "GET");
        guard.requireSelfUnlessAdmin(jwt, role, id);

        User user = userService.getUserById(id);
        if (user == null) {
            throw new UserNotFoundException("User not found with id: " + id);
        }
        return convertToDto(user);
    }

    @PutMapping("/{id}")
    public UserResponse updateUser(
            @PathVariable Long id,
            @Valid @RequestBody UserRegisterRequest request,
            @AuthenticationPrincipal Jwt jwt) {

        String role = guard.require(jwt, "/api/users/" + id, "PUT");
        guard.requireSelfUnlessAdmin(jwt, role, id);

        User updatedData = User.builder()
                .username(request.getUsername())
                .email(request.getEmail())
                .firstName(request.getFirstName())
                .lastName(request.getLastName())
                .build();

        User user = userService.updateUser(id, updatedData);
        if (user == null) {
            throw new UserNotFoundException("User not found with id: " + id);
        }
        return convertToDto(user);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteUser(
            @PathVariable Long id,
            @AuthenticationPrincipal Jwt jwt) {

        guard.require(jwt, "/api/users/" + id, "DELETE");

        if (!userService.deleteUser(id)) {
            throw new UserNotFoundException("User not found with id: " + id);
        }
    }

    private UserResponse convertToDto(User user) {
        return UserResponse.builder()
                .id(user.getId())
                .username(user.getUsername())
                .email(user.getEmail())
                .firstName(user.getFirstName())
                .lastName(user.getLastName())
                .fullName(user.getFullName())
                .createdAt(user.getCreatedAt())
                .updatedAt(user.getUpdatedAt())
                .build();
    }
}
