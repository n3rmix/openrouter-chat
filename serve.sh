#!/usr/bin/env bash
# Start the Vite dev server on all network interfaces, in the background.
#
#   ./serve.sh            start (prints the URLs and the PID)
#   ./serve.sh start      same as above
#   ./serve.sh stop       stop the server
#   ./serve.sh status     show whether it runs and the last log lines
#   ./serve.sh logs       follow the log
#
# Settings, all optional:
#   PORT=5173  HOST=0.0.0.0  LOG=dev-server.log  PID_FILE=.dev-server.pid
set -euo pipefail

cd "$(dirname "$0")"

PORT="${PORT:-5173}"
HOST="${HOST:-0.0.0.0}"
LOG="${LOG:-dev-server.log}"
PID_FILE="${PID_FILE:-.dev-server.pid}"
VITE="node_modules/.bin/vite"

running_pid() {
  [ -f "$PID_FILE" ] || return 1
  local pid
  pid="$(cat "$PID_FILE" 2>/dev/null || true)"
  [ -n "$pid" ] || return 1
  kill -0 "$pid" 2>/dev/null || return 1
  printf '%s' "$pid"
}

lan_address() {
  hostname -I 2>/dev/null | awk '{print $1}' || true
}

start() {
  local pid
  if pid="$(running_pid)"; then
    echo "Already running with PID $pid. Use './serve.sh stop' first."
    exit 0
  fi

  if [ ! -x "$VITE" ]; then
    echo "Installing dependencies…"
    npm install
  fi

  # Detach from the terminal so the server keeps running after logout.
  nohup "$VITE" --host "$HOST" --port "$PORT" --strictPort >"$LOG" 2>&1 &
  pid=$!
  echo "$pid" >"$PID_FILE"

  # Wait until the server answers, so the printed URL is real.
  local i=0
  while [ "$i" -lt 40 ]; do
    if ! kill -0 "$pid" 2>/dev/null; then
      echo "The server stopped at once. Last log lines:"
      tail -20 "$LOG"
      rm -f "$PID_FILE"
      exit 1
    fi
    if curl -fsS -o /dev/null "http://127.0.0.1:${PORT}/" 2>/dev/null; then
      echo "Server started with PID $pid (log: $LOG)."
      echo "  this computer:  http://127.0.0.1:${PORT}/"
      local ip
      ip="$(lan_address)"
      [ -n "$ip" ] && echo "  your network:   http://${ip}:${PORT}/"
      echo "Stop it with './serve.sh stop'."
      exit 0
    fi
    sleep 0.5
    i=$((i + 1))
  done

  echo "The server did not answer within 20 seconds. Last log lines:"
  tail -20 "$LOG"
  exit 1
}

stop() {
  local pid
  if ! pid="$(running_pid)"; then
    echo "Not running."
    rm -f "$PID_FILE"
    exit 0
  fi
  kill "$pid" 2>/dev/null || true
  local i=0
  while kill -0 "$pid" 2>/dev/null && [ "$i" -lt 20 ]; do
    sleep 0.5
    i=$((i + 1))
  done
  if kill -0 "$pid" 2>/dev/null; then
    kill -9 "$pid" 2>/dev/null || true
  fi
  rm -f "$PID_FILE"
  echo "Stopped."
}

status() {
  local pid
  if pid="$(running_pid)"; then
    echo "Running with PID $pid on port ${PORT}."
    echo "  http://127.0.0.1:${PORT}/"
    local ip
    ip="$(lan_address)"
    [ -n "$ip" ] && echo "  http://${ip}:${PORT}/"
  else
    echo "Not running."
  fi
  [ -f "$LOG" ] && { echo "--- last log lines ---"; tail -5 "$LOG"; }
  exit 0
}

case "${1:-start}" in
  start) start ;;
  stop) stop ;;
  restart) stop; start ;;
  status) status ;;
  logs) exec tail -f "$LOG" ;;
  *)
    echo "Use: $0 {start|stop|restart|status|logs}" >&2
    exit 2
    ;;
esac
