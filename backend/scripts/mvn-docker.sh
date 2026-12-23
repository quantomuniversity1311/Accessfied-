#!/usr/bin/env bash
# Runs Maven inside the official JDK 21 image (no local JDK required).
# Mounts the Docker socket so Testcontainers can start PostgreSQL for integration tests.
set -euo pipefail
cd "$(dirname "$0")/.."
SRC="$(pwd -W 2>/dev/null || pwd)"
MSYS_NO_PATHCONV=1 docker run --rm \
  -v qa-m2:/root/.m2 \
  -v "$SRC":/src -w /src \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -e TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal \
  --add-host=host.docker.internal:host-gateway \
  maven:3.9-eclipse-temurin-21 mvn -B "$@"
