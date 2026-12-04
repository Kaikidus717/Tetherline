#!/usr/bin/env bash
# Live sandbox authentication verification (development evidence).
# Requires the four pinned artifacts; exercises startup refusal and bearer auth.
set -u
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:$HOME/.cargo/bin
cd "$(dirname "$0")/.." || exit 2
BIN=${CARGO_TARGET_DIR:-$PWD/target}/debug/tetherline-sandbox
export TETHERLINE_PROGRAM_SO=$PWD/sandbox/artifacts/tetherline_program.so
export RISE_SDK_LOCALNET_ETERNAL_SO=$PWD/sandbox/artifacts/phoenix_eternal-mainnet.so
export RISE_SDK_LOCALNET_EMBER_SO=$PWD/sandbox/artifacts/phoenix_ember_program-mainnet.so
export RISE_SDK_LOCALNET_HAWKEYE_SO=$PWD/sandbox/artifacts/phoenix_hawkeye-mainnet.so
unset PHOENIX_MAINNET_BPF_PROGRAMS
PASS=0; FAIL=0
check() {
  if [ "$2" = "$3" ]; then
    echo "PASS $1 ($2)"; PASS=$((PASS + 1))
  else
    echo "FAIL $1 expected=$3 actual=$2"; FAIL=$((FAIL + 1))
  fi
}

echo "=== public bind without SANDBOX_AUTH_TOKEN must refuse to start ==="
SANDBOX_BIND=0.0.0.0:8787 SANDBOX_ALLOW_PUBLIC_BIND=1 SANDBOX_AUTH_TOKEN= timeout 20 "$BIN" >/tmp/auth-public.log 2>&1
check "public startup without secret refused" "$?" 1
check "startup log explains missing secret" "$(grep -c 'refusing public bind without SANDBOX_AUTH_TOKEN' /tmp/auth-public.log)" 1

echo "=== bearer authentication on a live sandbox ==="
SANDBOX_BIND=127.0.0.1:8788 SANDBOX_AUTH_TOKEN=verify-secret "$BIN" >/tmp/auth-token.log 2>&1 &
SB=$!
for _ in $(seq 1 60); do curl -sf http://127.0.0.1:8788/health -o /dev/null && break; sleep 1; done
check "health is public" "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8788/health)" 200
check "session without token" "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'content-type: application/json' -d '{"preset":"default"}' http://127.0.0.1:8788/session)" 401
check "session with wrong token" "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'authorization: Bearer nope' -H 'content-type: application/json' -d '{"preset":"default"}' http://127.0.0.1:8788/session)" 401
BODY=$(curl -s -X POST -H 'authorization: Bearer verify-secret' -H 'content-type: application/json' -d '{"preset":"default"}' http://127.0.0.1:8788/session)
SID=$(printf '%s' "$BODY" | sed -n 's/.*"sessionId":"\(s-[0-9a-f]*\)".*/\1/p')
check "valid token creates a session" "$([ -n "$SID" ] && echo yes)" yes
check "authenticated limits" "$(curl -s -o /dev/null -w '%{http_code}' -H 'authorization: Bearer verify-secret' -H "x-session-id: $SID" http://127.0.0.1:8788/limits)" 200
check "unauthenticated limits" "$(curl -s -o /dev/null -w '%{http_code}' -H "x-session-id: $SID" http://127.0.0.1:8788/limits)" 401
check "unauthenticated place" "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H "x-session-id: $SID" -H 'content-type: application/json' -H 'idempotency-key: live-auth-op' -d '{"side":"bid","numBaseLots":1,"priceInTicks":100500}' http://127.0.0.1:8788/place)" 401
check "authenticated place without idempotency key" "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'authorization: Bearer verify-secret' -H "x-session-id: $SID" -H 'content-type: application/json' -d '{"side":"bid","numBaseLots":1,"priceInTicks":100500}' http://127.0.0.1:8788/place)" 400
kill $SB 2>/dev/null
wait $SB 2>/dev/null

echo "RESULT: $PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]
