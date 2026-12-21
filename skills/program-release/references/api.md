# API-Only Service Release Reference

Applies to containerized HTTP/gRPC backend services, bare-metal/VM API binaries, and serverless/edge APIs.

---

## 1. Pre-Build API Contract & Schema Governance

An API release ships two things: the executable service and its wire contract. Run breaking-change gates in `prepare` (and on every PR) before building release artifacts:

- **REST / OpenAPI 3.x:** Run `oasdiff breaking <prev-tag-spec> <new-spec>` (fail non-major releases on breaking changes) and `oasdiff changelog` to populate release notes.
- **gRPC / Protobuf:** Run `buf lint` and `buf breaking --against '.git#tag=<prev-tag>'`.
- **GraphQL:** Run GraphQL Inspector breaking schema diff against the previous release schema.
- **Contract Publication:** Attach versioned `openapi.json`/`openapi.yaml` (or push Protobuf schemas to Buf Schema Registry) alongside the service release and trigger generated client SDK updates if applicable.

---

## 2. Release Artifact Patterns

### 2.1 Multi-Arch OCI Container Image (Primary)
- **Architectures:** Build `linux/amd64,linux/arm64` OCI Image Index via `docker/build-push-action` (Buildx) for portability across Intel/AMD and ARM/Graviton hosts.
- **Minimal Hardened Runtime:** Use `FROM scratch`, `gcr.io/distroless/static-debian12:nonroot`, or Chainguard/Wolfi distroless. Run as a fixed **non-root UID**, compatible with read-only root filesystem, zero shell or package manager in final stage.
- **Standard OCI Labels:** Always stamp `org.opencontainers.image.source`, `.revision`, `.version`, `.created`, and `.licenses` (links GHCR packages to the repo and aids auditability).
- **Supply-Chain Metadata & Scanning:**
  - Enable `provenance: mode=max` and `sbom: true` in `docker/build-push-action` (or run `syft` + `actions/attest-build-provenance` / `actions/attest-sbom`).
  - Sign the published OCI image digest with **Sigstore Cosign** keyless (OIDC) + attach `in-toto` attestations.
  - Gate promotion on vulnerability scan (`trivy` / `grype` failing on critical or fixable high CVEs).

### 2.2 Bare-Metal / VM Deployment
- Build static binary (Go `CGO_ENABLED=0` or Rust musl/pinned glibc) packaged into `.deb`/`.rpm` via `nfpm` alongside a hardened `systemd` unit (`DynamicUser=yes`, `NoNewPrivileges=yes`, `ProtectSystem=strict`, graceful `SIGTERM` drain timeout).

### 2.3 Serverless / Edge API
- Use immutable versioned deployments with traffic aliases rather than blind in-place overwrites:
  - **Cloudflare Workers:** Upload Version + gradual deployment percentage (`wrangler versions deploy`).
  - **AWS Lambda:** Publish immutable Version + shift weighted Alias (`live` / `canary`).
  - **Cloud Run:** Deploy tagged Revision (`--no-traffic --tag canary`) → verify → shift traffic.

---

## 3. Channels & Digest-Locked Promotion

For API services, release channels map to **deployment environments and traffic rings**:

1. **Build Once:** Build, scan, sign, and attest the multi-arch OCI image once per release/merge. Record the immutable **image digest** (`ghcr.io/org/api@sha256:<digest>`).
2. **Tagging Rules:**
   - **Immutable tags:** `:sha-<short>`, `:X.Y.Z` (never re-tag in production).
   - **Convenience channel tags:** `:X.Y`, `:X`, `:latest`, `:rc`, `:beta`, `:nightly` (for discovery/dev only).
   - **Production rule:** Deployment manifests (Kubernetes / GitOps / ArgoCD / Flux / Terraform / ECS) pin the **immutable `@sha256:...` digest**, never a mutable tag.
3. **Promotion Flow:**
   - `dev` / preview (auto-deploy from `dev` branch)
   - → `staging` / `rc` (promote verified digest; run integration, contract, and load smoke tests)
   - → `production` / `stable` (protected GitHub Environment approval + `cosign verify` / Kyverno admission check + digest bump PR/deploy).

---

## 4. Database Migrations & Zero-Downtime Rollout

- **Expand-and-Contract Invariant:** Run schema migrations in a dedicated **pre-rollout job/hook** before new service replicas receive traffic. Every migration must remain **backward-compatible with `N-1`** so rolling deployments and instant digest rollbacks never crash.
- **Destructive changes** (dropping/renaming columns or tables) occur only in a follow-up release after `N-1` is completely retired.
- **Progressive Rollout:** Use Blue/Green or Canary traffic shifting (e.g., 5% → 25% → 100%) with automated abort/rollback on elevated 5xx rate, p99 latency spike, or readiness probe failure.

---

## 5. Runtime Contract & Verification Checklist

- **Endpoints & Metadata:** Expose `/healthz` (process liveness — fast, no external dependency calls), `/readyz` (readiness — verifies DB/cache reachability cleanly), graceful `SIGTERM` connection draining, and build version/SHA/channel in startup logs and metrics (`build_info`).
- **Pre-promote:** Contract breaking-change gate (`oasdiff`/`buf`) green; container starts cleanly and passes `/healthz` + `/readyz` smoke tests; `cosign verify` and CVE gate green.
- **Post-deploy:** Running replicas report exact expected `@sha256:` digest and version/SHA; canary error rate and latency stay within SLO; rollback path to previous `@sha256:` digest verified.
