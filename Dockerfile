# The React app with its Go backend, in one image. docker-compose.yml runs it
# with a database; without one:
#
#   docker build -t excalidraw .
#   docker run -p 3002:3002 -v excalidraw-data:/data excalidraw
FROM --platform=${BUILDPLATFORM} node:24@sha256:8530f76a96d88820d288761f022e318970dda93d01536919fbc16076b7983e63 AS app

WORKDIR /src
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
COPY frontend .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile \
    --store-dir /pnpm/store --package-import-method copy \
    --config.fetch-timeout=600000
# the same as in "task build-app"
ENV VITE_APP_BACKEND_V2_GET_URL=/api/v2/ \
    VITE_APP_BACKEND_V2_POST_URL=/api/v2/post/ \
    VITE_APP_STORAGE_URL=/api/v1 \
    VITE_APP_WS_SERVER_URL=/
RUN pnpm build:app:docker

FROM --platform=${BUILDPLATFORM} golang:1.27 AS server

WORKDIR /src
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend .
ARG TARGETOS TARGETARCH
RUN CGO_ENABLED=0 GOOS=${TARGETOS} GOARCH=${TARGETARCH} \
    go build -trimpath -ldflags "-s -w" -o /out/excalidraw-server ./cmd/excalidraw-server \
    && mkdir /out/data

FROM gcr.io/distroless/static-debian12:nonroot

COPY --from=server /out/excalidraw-server /
COPY --from=server --chown=nonroot:nonroot /out/data /data
COPY --from=app /src/excalidraw-app/build /app
VOLUME /data
EXPOSE 3002
ENTRYPOINT ["/excalidraw-server", "-addr", ":3002", "-data", "/data", "-app", "/app"]
