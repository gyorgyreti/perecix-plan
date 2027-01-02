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

### Wall and floor materials via MCP

Read `get_project` first. Use `walls` for `ground` and `levelWalls` for other stored levels. Send commands together in `apply_commands` with `expectedProject` and `expectedRevision`. An invalid command rolls back the batch. Use `undo` with the new revision to revert it. The viewer stays read-only. See the [synthetic example](app/test/material-sample.mjs).

- `setWallFace` replaces the ordered `patches` for one `levelId`, `wallId` and `side` (`outside` on exterior walls or `room:<roomId>` on either room side). Send both sides in one batch for a whole wall. Each patch has a `finish` and optional integer mm limits. Measure `start/end` from wall.a along the centreline including arcs, and `bottom/top` above the floor. Missing limits reach the edges. Later patches cover earlier ones. Openings stay clear.
- `setFloorFinish` replaces the `finish` for a `levelId` and `roomId`. In either command use a material name, #RRGGBB color, pattern, width and height in mm (10–20000), and angle in degrees (0–359). Dimensions describe a tile, brick, board or repeated pattern block. Original MIT patterns include solid, plaster, stone, brick, wood, tile, subway, laminate and parquet.
- `setWallLayers` replaces `layers` for a `levelId` and `wallId`, ordered from the first listed room toward the opposite face. Each layer has `material`, `role` (text or null), `thickness` (positive integer mm or null) and thickness `status` (known, estimated or unknown for null). Complete sums must equal wall thickness. Partial sums must leave space for unknown layers. No construction or compliance is inferred.

Use empty arrays or a null floor finish to clear. Clear affected assignments before incompatible geometry edits. Plan colors and wall stripes identify finishes. The 3D view shows scaled patterns. Finishes never add thickness.

```json
{"type":"setWallFace","levelId":"ground","wallId":"room-1:east","side":"room:room-1","patches":[{"start":2500,"end":3900,"bottom":900,"top":1400,"finish":{"material":"Ceramic","color":"#79b6ac","pattern":"subway","width":200,"height":100,"angle":0}}]}
```

### Geometry checks

Use Geometry checks in the 2D or 3D level view, or call MCP `validate_project` with expectedProject and expectedRevision, optionally commands (preview only) and clearance in mm. The default 800 mm is a design estimate for clear width and approach depth on either side. Warnings do not block saving. The checker samples door swings and uses model parts with overlapping heights. Touching surfaces, stacked parts, chair/table, basin/vanity and sink/worktop pairs are exempt. Review intentional nesting manually. Route checks sample a straight line from the open doorway to the centre of the largest rectangular room cell every 50 mm or less. The reported width is twice the smallest sampled lateral clearance. Door approaches do not prove a continuous accessible route or code compliance.
