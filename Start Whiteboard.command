#!/bin/zsh
cd -- "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  print 'Install Node.js 22 or later, then open this file again.'
  read '?Press Enter to close.'
  exit 1
fi
if [[ ! -d node_modules ]]; then
  npm ci || exit 1
fi
if [[ ! -x native/recognize ]]; then
  npm run ocr:build || print 'Recognition is unavailable. Drawing and device sync will still work.'
fi
npm run build || exit 1
node server/index.mjs &
whiteboard_server_pid=$!
trap 'kill -TERM "$whiteboard_server_pid" 2>/dev/null' EXIT INT TERM
for whiteboard_attempt in {1..50}; do
  if ! kill -0 "$whiteboard_server_pid" 2>/dev/null; then
    print 'Whiteboard could not start. Check the error above.'
    read '?Press Enter to close.'
    exit 1
  fi
  if curl --silent --fail "http://localhost:${PORT:-4310}/api/info" >/dev/null; then
    open "http://localhost:${PORT:-4310}"
    break
  fi
  sleep 0.1
done
wait "$whiteboard_server_pid"
