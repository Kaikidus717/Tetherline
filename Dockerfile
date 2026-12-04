# syntax=docker/dockerfile:1
# TETHERLINE sandbox service — local LiteSVM only. No RPC, no keys, no funds.
# Build from the repo root: docker build -f sandbox/Dockerfile -t tetherline-sandbox .
FROM rust:1.89-bookworm AS builder
WORKDIR /build
COPY Cargo.toml Cargo.lock ./
COPY interface ./interface
COPY sdk ./sdk
COPY sandbox ./sandbox
COPY tests/tetherline-litesvm ./tests/tetherline-litesvm
COPY programs ./programs
RUN cargo build --release -p tetherline-sandbox

FROM debian:bookworm-slim AS runtime
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=builder /build/target/release/tetherline-sandbox /usr/local/bin/tetherline-sandbox
COPY sandbox/artifacts ./artifacts

# Pinned local artifacts (verified by /health on startup). No RPC fetching.
ENV TETHERLINE_PROGRAM_SO=/app/artifacts/tetherline_program.so \
    RISE_SDK_LOCALNET_ETERNAL_SO=/app/artifacts/phoenix_eternal-mainnet.so \
    RISE_SDK_LOCALNET_EMBER_SO=/app/artifacts/phoenix_ember_program-mainnet.so \
    RISE_SDK_LOCALNET_HAWKEYE_SO=/app/artifacts/phoenix_hawkeye-mainnet.so \
    SANDBOX_ALLOW_PUBLIC_BIND=1 \
    SANDBOX_MAX_SESSIONS=4

EXPOSE 8787
# Render injects PORT; bind there. Locally, defaults to 8787.
CMD ["sh", "-c", "SANDBOX_BIND=0.0.0.0:${PORT:-8787} exec tetherline-sandbox"]
