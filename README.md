# Perecix Plan

[Magyarul](README.hu.md)

Perecix Plan is a planned local-first residential design application for apartments and family homes, with synchronized 2D and 3D views and external AI control through MCP. It is not a certified engineering design tool.

**Status:** development preview, no public release. The viewer is read-only for geometry. The Mac development script opens a private SQLite sample, and an external MCP client may edit it via validated revisioned commands.

Start the viewer with `cd app && ./dev-mac.sh` (dependencies already installed). For a trusted local MCP client, use `app/mcp-mac.sh` as the absolute command; it opens the same sample. An explicit project path can be supplied to the script and to the viewer through `PERECIX_PLAN_PROJECT`. Client registration and packaged app support are not yet verified. Do not use real construction data until the project-management and validation layers are ready.

Mac development: `cd app && npm ci && ./dev-mac.sh` (Node 22, Tauri/Rust toolchain required). Use a supported local build cache when working offline.

- [Perecix](https://perecix.hu/) · [Common UI](https://github.com/gyorgyreti/perecix-common)
- Authorized maintainers: [shared development rules](https://github.com/gyorgyreti/perecix-internal/blob/main/kozos/szabalyok.md), [Plan project guide](https://github.com/gyorgyreti/perecix-internal/blob/main/plan/README.md), [development log](https://github.com/gyorgyreti/perecix-internal/blob/main/plan/development-log.md) (private).

MIT · info@perecix.hu
