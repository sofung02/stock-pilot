#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# StockPilot — No-Docker Deploy & Start Script (Linux / macOS)
# Usage:
#   ./scripts/deploy-nodocker.sh              # Build & run in foreground
#   ./scripts/deploy-nodocker.sh --daemon     # Build & run in background (logs in ./logs)
#   ./scripts/deploy-nodocker.sh --dev        # Run in hot-reload dev mode
# =============================================================================

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"
LOG_DIR="$ROOT_DIR/logs"
PID_DIR="$ROOT_DIR/.pids"

MODE="prod"
DAEMON=false
BACKEND_PORT="${BACKEND_PORT:-8000}"
FRONTEND_PORT="${FRONTEND_PORT:-3000}"
HOST_IP="${HOST_IP:-0.0.0.0}"

for arg in "$@"; do
  case "$arg" in
    --dev) MODE="dev" ;;
    --daemon|--background|-d) DAEMON=true ;;
    *) echo "Unknown option: $arg"; exit 1 ;;
  esac
done

echo "==> Checking prerequisites..."
command -v python3 >/dev/null 2>&1 || { echo "Error: python3 (3.11+) is required."; exit 1; }
command -v node >/dev/null 2>&1    || { echo "Error: node (20+) is required."; exit 1; }
command -v npm >/dev/null 2>&1     || { echo "Error: npm is required."; exit 1; }

mkdir -p "$LOG_DIR" "$PID_DIR"

# 1. Environment file (defaults to SQLite so no Postgres/Redis needed)
if [ ! -f "$ROOT_DIR/.env" ]; then
  echo "==> Creating .env for no-Docker mode (SQLite)..."
  cp "$ROOT_DIR/.env.example" "$ROOT_DIR/.env"
  # Switch DATABASE_URL to local SQLite for zero-dependency startup
  sed -i.bak 's|^DATABASE_URL=.*|DATABASE_URL=sqlite+aiosqlite:///./stockpilot.db|' "$ROOT_DIR/.env" && rm -f "$ROOT_DIR/.env.bak"
fi

# Load .env so NEXT_PUBLIC_API_URL etc. are available during frontend build
set -a
# shellcheck disable=SC1091
source "$ROOT_DIR/.env"
set +a

# 2. Backend setup
echo "==> Setting up Python backend..."
cd "$BACKEND_DIR"
if [ ! -x ".venv/bin/pip" ]; then
  rm -rf .venv
  if ! python3 -m venv .venv 2>/dev/null; then
    echo "==> python3-venv not installed. Attempting to install via apt-get..."
    if command -v apt-get >/dev/null 2>&1; then
      PY_VER="$(python3 -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")')"
      apt-get update -qq && apt-get install -y -qq "python${PY_VER}-venv" python3-venv python3-pip
      rm -rf .venv
      python3 -m venv .venv
    else
      echo "Error: Failed to create Python virtualenv. Please install python3-venv and retry."
      exit 1
    fi
  fi
fi
.venv/bin/pip install -q --upgrade pip
.venv/bin/pip install -q -r requirements.txt

# 3. Frontend setup
echo "==> Setting up Next.js frontend..."
cd "$FRONTEND_DIR"
npm install --no-audit --no-fund

if [ "$MODE" = "prod" ]; then
  echo "==> Building Next.js production bundle..."
  npm run build
fi

# 4. Stop any previously running instances
if [ -x "$ROOT_DIR/scripts/stop.sh" ]; then
  "$ROOT_DIR/scripts/stop.sh" >/dev/null 2>&1 || true
fi

# 5. Launch services
echo "==> Starting FastAPI backend on port $BACKEND_PORT..."
cd "$BACKEND_DIR"
if [ "$MODE" = "dev" ]; then
  BACKEND_CMD=(.venv/bin/uvicorn app.main:app --host "$HOST_IP" --port "$BACKEND_PORT" --reload)
else
  BACKEND_CMD=(.venv/bin/uvicorn app.main:app --host "$HOST_IP" --port "$BACKEND_PORT")
fi

echo "==> Starting Next.js frontend on port $FRONTEND_PORT..."
if [ "$MODE" = "dev" ]; then
  FRONTEND_CMD=(npm run dev -- -H "$HOST_IP" -p "$FRONTEND_PORT")
else
  FRONTEND_CMD=(npm run start -- -H "$HOST_IP" -p "$FRONTEND_PORT")
fi

if [ "$DAEMON" = true ]; then
  nohup "${BACKEND_CMD[@]}" >"$LOG_DIR/backend.log" 2>&1 &
  echo $! >"$PID_DIR/backend.pid"

  cd "$FRONTEND_DIR"
  nohup "${FRONTEND_CMD[@]}" >"$LOG_DIR/frontend.log" 2>&1 &
  echo $! >"$PID_DIR/frontend.pid"

  echo ""
  echo "StockPilot is running in the background!"
  echo "  Frontend: http://localhost:$FRONTEND_PORT"
  echo "  API Docs: http://localhost:$BACKEND_PORT/docs"
  echo "  Logs:     $LOG_DIR/backend.log & $LOG_DIR/frontend.log"
  echo "  Stop:     ./scripts/stop.sh"
else
  trap 'echo ""; echo "Stopping StockPilot..."; kill 0' INT TERM EXIT
  "${BACKEND_CMD[@]}" >"$LOG_DIR/backend.log" 2>&1 &
  cd "$FRONTEND_DIR"
  "${FRONTEND_CMD[@]}" >"$LOG_DIR/frontend.log" 2>&1 &

  echo ""
  echo "StockPilot is running! Press Ctrl+C to stop."
  echo "  Frontend: http://localhost:$FRONTEND_PORT"
  echo "  API Docs: http://localhost:$BACKEND_PORT/docs"
  echo "  Logs:     $LOG_DIR/backend.log & $LOG_DIR/frontend.log"
  wait
fi
