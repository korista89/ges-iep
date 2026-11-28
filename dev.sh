#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
(cd backend && python3 -m uvicorn app.main:app --port 8001) &
api_pid=$!
trap 'kill "$api_pid" 2>/dev/null || true' EXIT
cd frontend
npm run dev -- --port 3001
