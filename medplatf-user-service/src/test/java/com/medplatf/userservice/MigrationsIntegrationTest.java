package com.medplatf.userservice;

import com.medplatf.userservice.domain.model.MedicalEntry;
import com.medplatf.userservice.domain.model.WorkingHours;
import com.medplatf.userservice.domain.service.IdentityLinkService;
import com.medplatf.userservice.domain.service.PatientFileService;
import com.medplatf.userservice.domain.service.WorkingHoursService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.time.LocalTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Boots the whole application against real MySQL, with Keycloak unreachable
 * (KEYCLOAK_INTERNAL_URL points at a closed port in application-test.yml). Starting
 * at all proves two things: ddl-auto=validate accepts what Flyway built, and no
 * OIDC discovery happens at startup.
 */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = "spring.flyway.locations=classpath:db/migration,classpath:db/seed")
@ActiveProfiles("test")
class MigrationsIntegrationTest {

    @Container
    @ServiceConnection
    static MySQLContainer<?> mysql = new MySQLContainer<>("mysql:8.0");

    @Autowired JdbcTemplate jdbc;
    @Autowired IdentityLinkService identityLinkService;
    @Autowired WorkingHoursService workingHoursService;
    @Autowired PatientFileService fileService;

    @Test
    void allMigrationsApplied() {
        Integer applied = jdbc.queryForObject(
                "SELECT COUNT(*) FROM flyway_schema_history WHERE success = 1 AND version IS NOT NULL", Integer.class);
        assertThat(applied).isEqualTo(6);
    }

    @Test
    void seedMatchesFixedKeycloakIds() {
        String doctorSub = jdbc.queryForObject(
                "SELECT u.keycloak_id FROM users u JOIN doctors d ON d.id = u.id WHERE u.username = 'doctor1'", String.class);
        String patientSub = jdbc.queryForObject(
                "SELECT u.keycloak_id FROM users u JOIN patients p ON p.id = u.id WHERE u.username = 'patient1'", String.class);
        assertThat(doctorSub).isEqualTo("22222222-2222-4222-8222-222222222222");
        assertThat(patientSub).isEqualTo("33333333-3333-4333-8333-333333333333");
    }

    @Test
    void seedGivesPeopleNamesAndDoctorsHours() {
        assertThat(jdbc.queryForObject("SELECT last_name FROM users WHERE username = 'doctor2'", String.class))
                .isEqualTo("Haddad");
        assertThat(jdbc.queryForObject(
                "SELECT COUNT(*) FROM doctor_working_hours WHERE doctor_id = 9 AND day_of_week = 3", Integer.class))
                .isZero();
    }

    @Test
    void workingHoursCanBeReplaced() {
        workingHoursService.replaceHours(2L, List.of(
                WorkingHours.builder().dayOfWeek(1).startTime(LocalTime.of(9, 0)).endTime(LocalTime.of(12, 0)).build()));

        assertThat(workingHoursService.getHours(2L)).hasSize(1);
    }

    @Test
    void deletingAPatientRemovesTheirFile() {
        jdbc.update("INSERT INTO users (id, username, email) VALUES (500, 'gone', 'gone@medplatf.test')");
        jdbc.update("INSERT INTO patients (id) VALUES (500)");
        fileService.addEntry(500L, MedicalEntry.builder().type("NOTE").title("x").author("y").build());

        jdbc.update("DELETE FROM patients WHERE id = 500");

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM medical_entries WHERE patient_id = 500", Integer.class))
                .isZero();
    }

    @Test
    void linkingPersistsAgainstRealDatabase() {
        jdbc.update("INSERT INTO users (username, email) VALUES ('fresh', 'fresh@medplatf.test')");

        identityLinkService.linkIfNeeded("fresh-sub", "fresh@medplatf.test", true, "fresh");

        assertThat(jdbc.queryForObject("SELECT keycloak_id FROM users WHERE username = 'fresh'", String.class))
                .isEqualTo("fresh-sub");
    }
}
