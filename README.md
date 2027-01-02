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

A project holds up to **2,000 catalog objects**. Use `addObjectGroup` for 1–500 `addObject` items per group. Up to 50 commands share one revision and undo step. The stored JSON limit is 8 MiB. MCP accepts up to 4 MiB per request line and returns up to 32 MiB per response (UTF-8). Documents and other model data count toward these limits.

By default `get_project`, `apply_commands` and `undo` return the full snapshot. Pass `"summary":true` for the handle, revision, undo status and counts. To read objects in order, send `get_project` with `{"page":{"expectedProject":"<handle>","expectedRevision":1,"offset":0,"limit":100}}` using the current handle and revision. Advance the zero-based offset by the number returned until reaching `objectCount`. Restart on revision conflict. After a timeout or oversized response, check the summary and affected objects before retrying a write. Older viewers with a 250-object ceiling need updating to open larger projects.

- `setWallFace` replaces the ordered `patches` for one `levelId`, `wallId` and `side` (`outside` on exterior walls or `room:<roomId>` on either room side). Send both sides in one batch for a whole wall. Each patch has a `finish` and optional integer mm limits. Measure `start/end` from wall.a along the centreline including arcs, and `bottom/top` above the floor. Missing limits reach the edges. Later patches cover earlier ones. Openings stay clear.
- `setFloorFinish` replaces the `finish` for a `levelId` and `roomId`. In either command use a material name, #RRGGBB color, pattern, width and height in mm (10–20000), and angle in degrees (0–359). Dimensions describe a tile, brick, board or repeated pattern block. Original MIT patterns include solid, plaster, stone, brick, wood, tile, subway, laminate and parquet.
- `setWallLayers` replaces `layers` for a `levelId` and `wallId`, ordered from the first listed room toward the opposite face. Each layer has `material`, `role` (text or null), `thickness` (positive integer mm or null) and thickness `status` (known, estimated or unknown for null). Complete sums must equal wall thickness. Partial sums must leave space for unknown layers. No construction or compliance is inferred.

Use empty arrays or a null floor finish to clear. Clear affected assignments before incompatible geometry edits. Plan colors and wall stripes identify finishes. The 3D view shows scaled patterns. Finishes never add thickness.

```json
{"type":"setWallFace","levelId":"ground","wallId":"room-1:east","side":"room:room-1","patches":[{"start":2500,"end":3900,"bottom":900,"top":1400,"finish":{"material":"Ceramic","color":"#79b6ac","pattern":"subway","width":200,"height":100,"angle":0}}]}
```

### Geometry checks

Use Geometry checks in the 2D or 3D level view, or call MCP `validate_project` with expectedProject and expectedRevision, optionally commands (preview only) and clearance in mm. The default 800 mm is a design estimate for clear width and approach depth on either side. Warnings do not block saving. The checker samples door swings and uses model parts with overlapping heights. Touching surfaces, stacked parts, chair/table, basin/vanity and sink/worktop pairs are exempt. Review intentional nesting manually. Route checks sample a straight line from the open doorway to the centre of the largest rectangular room cell every 50 mm or less. The reported width is twice the smallest sampled lateral clearance. Door approaches do not prove a continuous accessible route or code compliance.

### Walking and vertical circulation

- On a straight shared wall use the wood-slider template from Opening Lab. The entire opening stays clear when open. Right follows wall A to B. Positive mounts on the normal (−dy, dx). Reserve one cut width on the chosen side. Use E for doors and garden gates.
- Stair Lab exports ramps via `upsertStaircase` with `mode: "ramp"`. Slope follows the rise and combined lengths of runs and arcs. Landings are level. Walk directly on same-zone ramps. Use F at either end for guided travel between levels. Optional `openingGuard` uses upper-level rail edges, starting at index 0 across the lower end, then the rails of successive treads. List omitted edges in `omit`. Check the proposed layout, especially on turns.
- For an inclined platform use `platform` on a staircase between levels. P starts guided travel. The folding tray, guide and load value are illustrative.
- Elevator examples use `upsertLift`, with main building stop IDs, shaft centre, outer dimensions, cabin clear dimensions, pit and headroom in mm. E calls the car. Walk in, cycle destinations with R, then press E. Exit after the doors open. Check the shaft against walls, roof, furnishings and other openings.
- Use `terrain.pools` for recessed rectangular pools, distinct from freestanding catalog objects. Enter with E near a clear edge, swim on the surface with WASD, and leave with E at a clear edge. Set centre x/y, width along X, length along Y, absolute rim elevation, depth below rim and freeboard to water, all in mm. Keep the excavation clear of buildings and other structures.
- Registry-backed MCP exposes `list_projects`, `create_project`, `select_project` and `project_image`. Use the latest generation and current active ID for changes. Selection and images require the target ID, handle and revision. Images are local simplified orthographic PNGs of one level, with walls cut at 1200 mm. They do not capture or change the live camera.

These are design previews. Verify dimensions, landings, overlaps, loads and applicable requirements independently.

### Recessed indoor pools

Use a main building room on the ground floor, a basement or a storey. The room slab sets the rim elevation. The following command uses millimetres, centre coordinates, outside dimensions and depth from rim to basin floor. The water is 120 mm below the rim. Reserve space below for the basin including an 80 mm base and keep 750 mm clear at the ladder on the positive y side.

```json
{"type":"upsertIndoorPool","pool":{"id":"spa","levelId":"ground","roomId":"hall","x":4500,"y":3600,"width":4800,"length":3600,"depth":1500,"freeboard":120}}
```

In Walk inside, choose Indoor pool. Press E at the ladder, swim with WASD, return to the ladder and press E to exit. Use `{"type":"removeIndoorPool","id":"spa"}` to remove it. Geometry checks are conservative and do not verify structure or waterproofing.
