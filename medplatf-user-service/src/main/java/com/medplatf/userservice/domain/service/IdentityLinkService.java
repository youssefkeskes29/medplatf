package com.medplatf.userservice.domain.service;

import com.medplatf.userservice.domain.exception.IdentityConflictException;
import com.medplatf.userservice.domain.model.User;
import com.medplatf.userservice.infrastructure.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;

@Service
@RequiredArgsConstructor
public class IdentityLinkService {

    private final UserRepository userRepository;

    /**
     * Returns the row linked to this Keycloak subject, linking it first if needed.
     * Returns empty when no row matches, which is normal for an admin without a profile.
     *
     * An email only counts when Keycloak marks it verified. Users can edit their own
     * email in the Keycloak account console, so an unverified one could otherwise claim
     * somebody else's row. Usernames cannot be edited in this realm.
     *
     * @throws IdentityConflictException if the email and username point at different
     *         rows, or the matching row is already linked to another identity
     */
    @Transactional
    public Optional<User> linkIfNeeded(String subject, String email, boolean emailVerified, String username) {
        Optional<User> linked = userRepository.findByKeycloakId(subject);
        if (linked.isPresent()) {
            return linked;
        }

        Optional<User> byEmail = emailVerified && email != null
                ? userRepository.findByEmail(email) : Optional.empty();
        Optional<User> byUsername = username != null
                ? userRepository.findByUsername(username) : Optional.empty();

        if (byEmail.isPresent() && byUsername.isPresent()
                && !byEmail.get().getId().equals(byUsername.get().getId())) {
            throw new IdentityConflictException(
                    "This login matches two different accounts by email and username. Ask an administrator to fix them.");
        }

        Optional<User> match = byEmail.isPresent() ? byEmail : byUsername;
        if (match.isEmpty()) {
            return Optional.empty();
        }

        User user = match.get();
        if (user.getKeycloakId() != null) {
            throw new IdentityConflictException(
                    "This account is already linked to another login. Ask an administrator to check it.");
        }

        user.setKeycloakId(subject);
        try {
            return Optional.of(userRepository.saveAndFlush(user));
        } catch (DataIntegrityViolationException e) {
            throw new IdentityConflictException("This account was linked by another request. Try again.");
        }
    }
}
