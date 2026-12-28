#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd -- "$(dirname -- "$0")" && pwd)"
cd "$PROJECT_DIR"
PORT="${PORT:-3000}"
: "${OPENCODE_WEB_DIR:?OPENCODE_WEB_DIR must be set by the worker}"
[[ "$PORT" =~ ^[0-9]+$ ]] && (( PORT > 0 && PORT < 65536 )) || { echo "Invalid PORT: $PORT" >&2; exit 1; }
SOURCE_DIR="$PROJECT_DIR/public"
BUILD_DIR="$PROJECT_DIR/dist"

/usr/bin/time -p test -f "$SOURCE_DIR/index.html"
# This game is plain HTML/CSS/JS and has no external package dependencies to install.
/usr/bin/time -p rm -rf "$BUILD_DIR"
/usr/bin/time -p mkdir -p "$BUILD_DIR"
/usr/bin/time -p cp -R "$SOURCE_DIR/." "$BUILD_DIR/"
/usr/bin/time -p test -f "$BUILD_DIR/index.html"
/usr/bin/time -p mkdir -p "$OPENCODE_WEB_DIR"
/usr/bin/time -p node -e 'const fs=require("node:fs"); const path=require("node:path"); const [project,directory,output]=process.argv.slice(1); fs.writeFileSync(output, JSON.stringify({project:path.resolve(project),directory:path.resolve(directory)}));' "$PROJECT_DIR" "$BUILD_DIR" "$OPENCODE_WEB_DIR/deployment-output.json"
/usr/bin/time -p python3 -m http.server "$PORT" --bind 0.0.0.0 --directory "$BUILD_DIR"
