#!/usr/bin/env bash
# Serve on all interfaces so the TV browser can reach it over LAN.
cd "$(dirname "$0")"
exec .venv/bin/uvicorn "app.main:create_app" --factory --host 0.0.0.0 --port 8000
