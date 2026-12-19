package com.medplatf.userservice.api;

import com.medplatf.userservice.api.controller.AccessGuard;
import com.medplatf.userservice.api.controller.DoctorController;
import com.medplatf.userservice.api.controller.GlobalExceptionHandler;
import com.medplatf.userservice.api.controller.PatientController;
import com.medplatf.userservice.api.controller.PatientFileController;
import com.medplatf.userservice.api.controller.UserController;
import com.medplatf.userservice.config.CasbinConfig;
import com.medplatf.userservice.config.SecurityConfig;
import com.medplatf.userservice.domain.exception.IdentityConflictException;
import com.medplatf.userservice.domain.model.Doctor;
import com.medplatf.userservice.domain.model.MedicalEntry;
import com.medplatf.userservice.domain.model.Patient;
import com.medplatf.userservice.domain.model.User;
import com.medplatf.userservice.domain.service.DoctorService;
import com.medplatf.userservice.domain.service.IdentityLinkService;
import com.medplatf.userservice.domain.service.PatientFileService;
import com.medplatf.userservice.domain.service.PatientService;
import com.medplatf.userservice.domain.service.UserService;
import com.medplatf.userservice.domain.service.WorkingHoursService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.JwtRequestPostProcessor;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.List;
import java.util.Map;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = {UserController.class, DoctorController.class, PatientController.class, PatientFileController.class})
@Import({SecurityConfig.class, CasbinConfig.class, AccessGuard.class, GlobalExceptionHandler.class})
@ActiveProfiles("test")
class SecurityWebTest {

    private static final String KEY = "test-api-key";
    private static final String SUB = "33333333-3333-4333-8333-333333333333";

    @Autowired MockMvc mvc;

    @MockitoBean UserService userService;
    @MockitoBean DoctorService doctorService;
    @MockitoBean PatientService patientService;
    @MockitoBean PatientFileService fileService;
    @MockitoBean WorkingHoursService workingHoursService;
    @MockitoBean IdentityLinkService identityLinkService;
    @MockitoBean JwtDecoder jwtDecoder;

    private final User owner = User.builder().id(3L).username("patient1").email("p@x.test").keycloakId(SUB).build();

    @BeforeEach
    void ownerIsLinked() {
        when(userService.getUserByKeycloakId(SUB)).thenReturn(owner);
        when(userService.getUserById(anyLong())).thenReturn(owner);
        when(userService.getAllUsers()).thenReturn(List.of());
        when(doctorService.getAllDoctors()).thenReturn(List.of());
        when(patientService.getAllPatients()).thenReturn(List.of());
    }

    private static JwtRequestPostProcessor as(String role) {
        return jwt().jwt(j -> j.subject(SUB).claim("realm_access", Map.of("roles", List.of(role))));
    }

    private static MockHttpServletRequestBuilder withKey(MockHttpServletRequestBuilder builder) {
        return builder.header("X-API-Key", KEY);
    }


    @Test
    void missingApiKeyIsRejected() throws Exception {
        mvc.perform(get("/api/users").with(as("ADMIN")))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void wrongApiKeyIsRejected() throws Exception {
        mvc.perform(get("/api/users").header("X-API-Key", "nope").with(as("ADMIN")))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void validKeyWithoutTokenIsRejected() throws Exception {
        mvc.perform(withKey(get("/api/users"))).andExpect(status().isUnauthorized());
    }

    @Test
    void validKeyAndTokenPass() throws Exception {
        mvc.perform(withKey(get("/api/users")).with(as("ADMIN"))).andExpect(status().isOk());
    }


    @ParameterizedTest(name = "{0} {1} {2} -> {3}")
    @CsvSource({
            "PATIENT, GET,    /api/users,       403",
            "DOCTOR,  GET,    /api/users,       403",
            "ADMIN,   GET,    /api/users,       200",
            "PATIENT, DELETE, /api/users/3,     403",
            "DOCTOR,  DELETE, /api/users/3,     403",
            "PATIENT, GET,    /api/patients,    403",
            "DOCTOR,  GET,    /api/patients,    200",
            "ADMIN,   GET,    /api/patients,    200",
            "PATIENT, DELETE, /api/patients/3,  403",
            "DOCTOR,  DELETE, /api/patients/3,  403",
            "PATIENT, GET,    /api/doctors,     200",
            "DOCTOR,  GET,    /api/doctors,     403",
            "ADMIN,   GET,    /api/doctors,     200",
            "PATIENT, DELETE, /api/doctors/2,   403",
            "DOCTOR,  DELETE, /api/doctors/2,   403",
            "DOCTOR,  GET,    /api/patients/me, 403",
            "ADMIN,   GET,    /api/patients/me, 403",
            "PATIENT, GET,    /api/doctors/me,  403",
            "ADMIN,   GET,    /api/doctors/me,  403",
    })
    void casbinRules(String role, String method, String path, int expected) throws Exception {
        mvc.perform(withKey(request(HttpMethod.valueOf(method), path)).with(as(role)))
                .andExpect(status().is(expected));
    }

    @Test
    void tokenWithoutRolesIsForbiddenNotServerError() throws Exception {
        mvc.perform(withKey(get("/api/users")).with(jwt().jwt(j -> j.subject(SUB))))
                .andExpect(status().isForbidden());
    }


    @Test
    void patientCannotReadAnotherUser() throws Exception {
        mvc.perform(withKey(get("/api/users/99")).with(as("PATIENT"))).andExpect(status().isForbidden());
    }

    @Test
    void patientCanReadOwnUser() throws Exception {
        mvc.perform(withKey(get("/api/users/3")).with(as("PATIENT"))).andExpect(status().isOk());
    }

    @Test
    void patientCannotOverwriteAnotherUser() throws Exception {
        mvc.perform(withKey(put("/api/users/99")).with(as("PATIENT"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"hijack\",\"email\":\"h@x.test\"}"))
                .andExpect(status().isForbidden());
        verify(userService, never()).updateUser(anyLong(), any());
    }

    @Test
    void doctorCannotUpdateAnotherDoctor() throws Exception {
        mvc.perform(withKey(put("/api/doctors/99")).with(as("DOCTOR"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":99,\"licenseNumber\":\"X\",\"specialization\":\"Y\",\"yearsOfExperience\":1}"))
                .andExpect(status().isForbidden());
        verify(doctorService, never()).updateDoctor(anyLong(), any());
    }

    @Test
    void patientCannotReadAnotherPatient() throws Exception {
        mvc.perform(withKey(get("/api/patients/99")).with(as("PATIENT"))).andExpect(status().isForbidden());
    }


    @Test
    void patientMeReturnsOwnProfile() throws Exception {
        when(patientService.getPatientById(3L)).thenReturn(Patient.builder().id(3L).user(owner).build());
        mvc.perform(withKey(get("/api/patients/me")).with(as("PATIENT")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(3))
                .andExpect(jsonPath("$.keycloakId").value(SUB));
    }

    @Test
    void doctorMeReturnsOwnProfile() throws Exception {
        when(doctorService.getDoctorById(3L)).thenReturn(Doctor.builder().id(3L).user(owner).build());
        mvc.perform(withKey(get("/api/doctors/me")).with(as("DOCTOR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(3));
    }

    @Test
    void meWithoutLinkedAccountIsForbidden() throws Exception {
        when(userService.getUserByKeycloakId(SUB)).thenReturn(null);
        mvc.perform(withKey(get("/api/patients/me")).with(as("PATIENT"))).andExpect(status().isForbidden());
    }


    @Test
    void nameFallsBackToUsername() throws Exception {
        when(patientService.getPatientById(3L)).thenReturn(Patient.builder().id(3L).user(owner).build());
        mvc.perform(withKey(get("/api/patients/me")).with(as("PATIENT")))
                .andExpect(jsonPath("$.fullName").value("patient1"));
    }

    @Test
    void fullNameIsReturned() throws Exception {
        owner.setFirstName("Ahmed");
        owner.setLastName("Ben Ali");
        when(patientService.getPatientById(3L)).thenReturn(Patient.builder().id(3L).user(owner).build());
        mvc.perform(withKey(get("/api/patients/me")).with(as("PATIENT")))
                .andExpect(jsonPath("$.fullName").value("Ahmed Ben Ali"));
    }


    private static final String ENTRY = "{\"type\":\"ALLERGY\",\"title\":\"Pollen\"}";

    @Test
    void patientReadsOwnFile() throws Exception {
        mvc.perform(withKey(get("/api/patients/3/file")).with(as("PATIENT"))).andExpect(status().isOk());
    }

    @Test
    void patientCannotReadAnotherFile() throws Exception {
        mvc.perform(withKey(get("/api/patients/99/file")).with(as("PATIENT"))).andExpect(status().isForbidden());
    }

    @Test
    void doctorReadsAnyFile() throws Exception {
        mvc.perform(withKey(get("/api/patients/99/file")).with(as("DOCTOR"))).andExpect(status().isOk());
    }

    @Test
    void patientCannotWriteToTheirFile() throws Exception {
        mvc.perform(withKey(post("/api/patients/3/file/entries")).with(as("PATIENT"))
                        .contentType(MediaType.APPLICATION_JSON).content(ENTRY))
                .andExpect(status().isForbidden());
        verify(fileService, never()).addEntry(anyLong(), any());
    }

    @Test
    void patientCannotDeleteFromTheirFile() throws Exception {
        mvc.perform(withKey(delete("/api/patients/3/file/entries/1")).with(as("PATIENT")))
                .andExpect(status().isForbidden());
    }

    @Test
    void doctorAddsAnEntrySignedWithTheirName() throws Exception {
        when(fileService.addEntry(eq(3L), any())).thenAnswer(i -> i.getArgument(1));
        mvc.perform(withKey(post("/api/patients/3/file/entries"))
                        .with(jwt().jwt(j -> j.subject(SUB).claim("name", "Nadia Haddad")
                                .claim("realm_access", Map.of("roles", List.of("DOCTOR")))))
                        .contentType(MediaType.APPLICATION_JSON).content(ENTRY))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.author").value("Dr Nadia Haddad"));
    }

    @Test
    void doctorCannotDeleteAPatientThroughTheFileRules() throws Exception {
        mvc.perform(withKey(delete("/api/patients/3")).with(as("DOCTOR"))).andExpect(status().isForbidden());
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "{\"type\":\"WRONG\",\"title\":\"x\"}",
            "{\"type\":\"ALLERGY\",\"title\":\"\"}",
    })
    void invalidEntryIs400(String body) throws Exception {
        mvc.perform(withKey(post("/api/patients/3/file/entries")).with(as("DOCTOR"))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest());
    }


    private static final String WEEK = "{\"days\":[{\"dayOfWeek\":1,\"startTime\":\"08:00\",\"endTime\":\"12:00\"}]}";

    @Test
    void everyRoleCanReadASchedule() throws Exception {
        mvc.perform(withKey(get("/api/doctors/4/schedule")).with(as("PATIENT"))).andExpect(status().isOk());
        mvc.perform(withKey(get("/api/doctors/4/schedule")).with(as("DOCTOR"))).andExpect(status().isOk());
    }

    @Test
    void doctorChangesOwnSchedule() throws Exception {
        mvc.perform(withKey(put("/api/doctors/3/schedule")).with(as("DOCTOR"))
                        .contentType(MediaType.APPLICATION_JSON).content(WEEK))
                .andExpect(status().isOk());
    }

    @Test
    void doctorCannotChangeAnotherSchedule() throws Exception {
        mvc.perform(withKey(put("/api/doctors/99/schedule")).with(as("DOCTOR"))
                        .contentType(MediaType.APPLICATION_JSON).content(WEEK))
                .andExpect(status().isForbidden());
        verify(workingHoursService, never()).replaceHours(anyLong(), any());
    }

    @Test
    void patientCannotChangeASchedule() throws Exception {
        mvc.perform(withKey(put("/api/doctors/3/schedule")).with(as("PATIENT"))
                        .contentType(MediaType.APPLICATION_JSON).content(WEEK))
                .andExpect(status().isForbidden());
    }

    @Test
    void dayEndingBeforeItStartsIs400() throws Exception {
        mvc.perform(withKey(put("/api/doctors/3/schedule")).with(as("ADMIN"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"days\":[{\"dayOfWeek\":1,\"startTime\":\"12:00\",\"endTime\":\"08:00\"}]}"))
                .andExpect(status().isBadRequest());
    }


    @Test
    void everyAuthenticatedCallAttemptsLinking() throws Exception {
        mvc.perform(withKey(get("/api/users")).with(jwt().jwt(j -> j.subject(SUB)
                        .claim("email", "p@x.test").claim("email_verified", true)
                        .claim("preferred_username", "patient1")
                        .claim("realm_access", Map.of("roles", List.of("ADMIN"))))))
                .andExpect(status().isOk());
        verify(identityLinkService).linkIfNeeded(SUB, "p@x.test", true, "patient1");
    }

    @Test
    void linkingConflictReturns409() throws Exception {
        when(identityLinkService.linkIfNeeded(anyString(), any(), anyBoolean(), any()))
                .thenThrow(new IdentityConflictException("already linked"));
        mvc.perform(withKey(get("/api/users")).with(as("ADMIN")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("already linked"));
    }

    @Test
    void deletingAccountWithProfileReturns409() throws Exception {
        when(userService.deleteUser(eq(3L))).thenThrow(new DataIntegrityViolationException("fk"));
        mvc.perform(withKey(delete("/api/users/3")).with(as("ADMIN"))).andExpect(status().isConflict());
    }
}
