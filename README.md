# Perecix Plan

[Magyarul](README.hu.md)

Perecix Plan is a planned local-first residential design application for apartments and family homes, with synchronized 2D and 3D views and external AI control through MCP. It is not a certified engineering design tool.

**Status:** development preview, no public release. The viewer is read-only for geometry. The Mac development script opens a private SQLite sample, and an external MCP client may edit it via validated revisioned commands.

Start the viewer with `cd app && ./dev-mac.sh` (dependencies already installed). For a trusted local MCP client, use `app/mcp-mac.sh` as the absolute command; it opens the same sample. An explicit project path can be supplied to the script and to the viewer through `PERECIX_PLAN_PROJECT`. Client registration and packaged app support are not yet verified. Do not use real construction data until the project-management and validation layers are ready.

Mac development: `cd app && npm ci && ./dev-mac.sh` (Node 22, Tauri/Rust toolchain required). Use a supported local build cache when working offline.

For chat assistants on the connected Mac, `app/dot-mac.sh read` reads the project through MCP and verifies that it matches the running viewer. The `tools` action lists the MCP schemas. `apply` and `undo` accept JSON on stdin with the exact `expectedProject` and `expectedRevision` from the last read (and `commands` for apply). They refuse another project or stale revision. No external API or public network endpoint is used.

Use MCP `get_opening_catalog` or `app/dot-mac.sh openings` for opening templates. Use millimetres with `addOpening` and `updateOpening`. Replace the complete `operation` object when editing it. The optional `documents` list stores HTTPS references without verifying documents or product matches.

- [Perecix](https://perecix.hu/) · [Common UI](https://github.com/gyorgyreti/perecix-common)
- Authorized maintainers: [shared development rules](https://github.com/gyorgyreti/perecix-internal/blob/main/kozos/szabalyok.md), [Plan project guide](https://github.com/gyorgyreti/perecix-internal/blob/main/plan/README.md), [development log](https://github.com/gyorgyreti/perecix-internal/blob/main/plan/development-log.md) (private).

MIT · info@perecix.hu

Start Object Lab with `cd app && ./lab-mac.sh`; local URL `http://127.0.0.1:14784/lab.html`. MCP `get_object_catalog` and `dot-mac.sh objects` list generic objects; `addObject`, `replaceObject`, `removeObject` are revision-checked project commands. The Lab cannot edit projects.
