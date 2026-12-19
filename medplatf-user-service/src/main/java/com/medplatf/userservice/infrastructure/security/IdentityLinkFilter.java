package com.medplatf.userservice.infrastructure.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.medplatf.userservice.domain.exception.IdentityConflictException;
import com.medplatf.userservice.domain.service.IdentityLinkService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Map;

/** Links the caller's Keycloak identity to a users row on their first authenticated call. */
public class IdentityLinkFilter extends OncePerRequestFilter {

    private final IdentityLinkService identityLinkService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public IdentityLinkFilter(IdentityLinkService identityLinkService) {
        this.identityLinkService = identityLinkService;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof Jwt jwt) {
            try {
                identityLinkService.linkIfNeeded(
                        jwt.getSubject(),
                        jwt.getClaimAsString("email"),
                        Boolean.TRUE.equals(jwt.getClaimAsBoolean("email_verified")),
                        jwt.getClaimAsString("preferred_username"));
            } catch (IdentityConflictException e) {
                response.setStatus(HttpServletResponse.SC_CONFLICT);
                response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                objectMapper.writeValue(response.getWriter(), Map.of("error", e.getMessage()));
                return;
            }
        }
        filterChain.doFilter(request, response);
    }
}
