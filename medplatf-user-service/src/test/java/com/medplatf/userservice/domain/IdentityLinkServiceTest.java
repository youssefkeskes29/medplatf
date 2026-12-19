package com.medplatf.userservice.domain;

import com.medplatf.userservice.domain.exception.IdentityConflictException;
import com.medplatf.userservice.domain.model.User;
import com.medplatf.userservice.domain.service.IdentityLinkService;
import com.medplatf.userservice.infrastructure.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.dao.DataIntegrityViolationException;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class IdentityLinkServiceTest {

    private static final String SUB = "sub-1";

    @Mock UserRepository repository;
    @InjectMocks IdentityLinkService service;

    private User row(long id, String keycloakId) {
        return User.builder().id(id).username("u" + id).email(id + "@x.test").keycloakId(keycloakId).build();
    }

    @BeforeEach
    void defaults() {
        when(repository.findByKeycloakId(SUB)).thenReturn(Optional.empty());
        when(repository.findByEmail(any())).thenReturn(Optional.empty());
        when(repository.findByUsername(any())).thenReturn(Optional.empty());
        when(repository.saveAndFlush(any())).thenAnswer(i -> i.getArgument(0));
    }

    @Test
    void alreadyLinkedSubjectIsReturnedWithoutWriting() {
        User linked = row(1, SUB);
        when(repository.findByKeycloakId(SUB)).thenReturn(Optional.of(linked));

        assertThat(service.linkIfNeeded(SUB, "a@x.test", true, "a")).contains(linked);
        verify(repository, never()).saveAndFlush(any());
    }

    @Test
    void linksByVerifiedEmail() {
        when(repository.findByEmail("a@x.test")).thenReturn(Optional.of(row(1, null)));

        assertThat(service.linkIfNeeded(SUB, "a@x.test", true, "other")).get()
                .extracting(User::getKeycloakId).isEqualTo(SUB);
    }

    @Test
    void linksByUsernameWhenEmailDoesNotMatch() {
        when(repository.findByUsername("a")).thenReturn(Optional.of(row(1, null)));

        assertThat(service.linkIfNeeded(SUB, "none@x.test", true, "a")).get()
                .extracting(User::getKeycloakId).isEqualTo(SUB);
    }

    @Test
    void unverifiedEmailCannotClaimARow() {
        when(repository.findByEmail("victim@x.test")).thenReturn(Optional.of(row(1, null)));

        assertThat(service.linkIfNeeded(SUB, "victim@x.test", false, "attacker")).isEmpty();
        verify(repository, never()).saveAndFlush(any());
    }

    @Test
    void noMatchLeavesCallerUnlinked() {
        assertThat(service.linkIfNeeded(SUB, "none@x.test", true, "none")).isEmpty();
        verify(repository, never()).saveAndFlush(any());
    }

    @Test
    void emailAndUsernameOnDifferentRowsIsAmbiguous() {
        when(repository.findByEmail("a@x.test")).thenReturn(Optional.of(row(1, null)));
        when(repository.findByUsername("b")).thenReturn(Optional.of(row(2, null)));

        assertThatThrownBy(() -> service.linkIfNeeded(SUB, "a@x.test", true, "b"))
                .isInstanceOf(IdentityConflictException.class);
        verify(repository, never()).saveAndFlush(any());
    }

    @Test
    void rowLinkedToAnotherIdentityIsRejected() {
        when(repository.findByEmail("a@x.test")).thenReturn(Optional.of(row(1, "someone-else")));

        assertThatThrownBy(() -> service.linkIfNeeded(SUB, "a@x.test", true, "a"))
                .isInstanceOf(IdentityConflictException.class);
        verify(repository, never()).saveAndFlush(any());
    }

    @Test
    void concurrentLinkSurfacesAsConflict() {
        when(repository.findByEmail("a@x.test")).thenReturn(Optional.of(row(1, null)));
        when(repository.saveAndFlush(any())).thenThrow(new DataIntegrityViolationException("unique"));

        assertThatThrownBy(() -> service.linkIfNeeded(SUB, "a@x.test", true, "a"))
                .isInstanceOf(IdentityConflictException.class);
    }
}
