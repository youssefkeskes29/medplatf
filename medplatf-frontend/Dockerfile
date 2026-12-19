FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Vite inlines these at build time. They are public values, not secrets.
ARG VITE_KEYCLOAK_URL=http://localhost:8080
ARG VITE_KEYCLOAK_REALM=medplatf
ARG VITE_KEYCLOAK_CLIENT_ID=medplatf-frontend
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
ENV USER_SERVICE_HOST=user-service \
    USER_SERVICE_PORT=8081 \
    APPOINTMENT_SERVICE_HOST=appointment-service \
    APPOINTMENT_SERVICE_PORT=5000
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --retries=6 \
    CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
