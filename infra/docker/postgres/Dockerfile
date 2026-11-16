# syntax=docker/dockerfile:1
# PostgreSQL 18 with pgBackRest for WAL archiving and base backups.
FROM postgres:18-bookworm

RUN apt-get update \
  && apt-get install -y --no-install-recommends pgbackrest ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY infra/backup/pgbackrest.conf.example /etc/pgbackrest/pgbackrest.conf.example
