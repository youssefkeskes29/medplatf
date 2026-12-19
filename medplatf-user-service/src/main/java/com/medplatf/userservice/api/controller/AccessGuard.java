package com.medplatf.userservice.api.controller;

import com.medplatf.userservice.domain.exception.AccessDeniedException;
import com.medplatf.userservice.domain.model.User;
import com.medplatf.userservice.domain.service.UserService;
import lombok.RequiredArgsConstructor;
import org.casbin.jcasbin.main.Enforcer;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

/** Casbin and ownership checks shared by the controllers. */
@Component
@RequiredArgsConstructor
public class AccessGuard {

    static final String ADMIN = "ADMIN";

    private final Enforcer enforcer;
    private final UserService userService;

    /** Returns the caller's role, or throws if Casbin denies the action. */
    public String require(Jwt jwt, String object, String action) {
        String role = role(jwt);
        if (!enforcer.enforce(role, object, action)) {
            throw new AccessDeniedException("Access Denied: insufficient permissions for this action.");
        }
        return role;
    }

    /** Everyone except an admin may only touch the row linked to their own identity. */
    public void requireSelfUnlessAdmin(Jwt jwt, String role, Long id) {
        if (!ADMIN.equals(role) && !id.equals(ownUserId(jwt))) {
            throw new AccessDeniedException("Access Denied: you can only access your own profile.");
        }
    }

    public Long ownUserId(Jwt jwt) {
        User user = userService.getUserByKeycloakId(jwt.getSubject());
        if (user == null) {
            throw new AccessDeniedException("Access Denied: no linked application user found for this identity.");
        }
        return user.getId();
    }

    private String role(Jwt jwt) {
        Map<String, Object> realmAccess = jwt.getClaim("realm_access");
        Object roles = realmAccess == null ? null : realmAccess.get("roles");
        if (roles instanceof List<?> list) {
            for (String candidate : List.of(ADMIN, "DOCTOR", "PATIENT")) {
                if (list.contains(candidate)) {
                    return candidate;
                }
            }
        }
        throw new AccessDeniedException("Access Denied: no valid application role found in token.");
    }
}
