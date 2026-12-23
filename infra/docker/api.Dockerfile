# Build: docker build -f infra/docker/api.Dockerfile backend
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml .
RUN --mount=type=cache,target=/root/.m2 mvn -q -B dependency:go-offline
COPY src ./src
RUN --mount=type=cache,target=/root/.m2 mvn -q -B -DskipTests package && cp target/quantum-access-api.jar /app.jar

FROM eclipse-temurin:21-jre
RUN groupadd --system qa && useradd --system --gid qa --home-dir /app --shell /usr/sbin/nologin qa \
    && mkdir -p /app /var/lib/quantum-access/photos && chown -R qa:qa /app /var/lib/quantum-access
WORKDIR /app
COPY --from=build --chown=qa:qa /app.jar /app/app.jar
USER qa
ENV QA_PHOTO_DIR=/var/lib/quantum-access/photos \
    JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=60s --retries=5 \
  CMD ["bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/8080 && printf 'GET /actuator/health/readiness HTTP/1.0\\r\\n\\r\\n' >&3 && grep -q '\"UP\"' <&3"]
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
