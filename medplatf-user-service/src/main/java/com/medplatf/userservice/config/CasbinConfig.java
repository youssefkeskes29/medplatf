package com.medplatf.userservice.config;

import org.casbin.jcasbin.main.Enforcer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;

@Configuration
public class CasbinConfig {

    @Bean
    public Enforcer enforcer() throws IOException {
        // jCasbin reads from file paths, and these resources live inside the jar.
        return new Enforcer(extract("/casbin/model.conf", ".conf"), extract("/casbin/policy.csv", ".csv"));
    }

    private String extract(String resource, String suffix) throws IOException {
        Path target = Files.createTempFile("casbin", suffix);
        target.toFile().deleteOnExit();
        try (InputStream in = getClass().getResourceAsStream(resource)) {
            Files.copy(in, target, StandardCopyOption.REPLACE_EXISTING);
        }
        return target.toString();
    }
}
