# Perecix Plan

[English](README.md)

A Perecix Plan egy tervezett, helyben működő lakás- és családiház-tervező, összekapcsolt 2D és 3D nézettel, valamint külső AI-vezérléssel MCP-n keresztül. Nem hitelesített mérnöki tervezőprogram.

**Állapot:** fejlesztői előnézet, nyilvános kiadás még nincs. A nézegetőn geometria nem szerkeszthető. A Mac fejlesztői script privát SQLite-mintát nyit meg, amelyet külső MCP-kliens validált, revíziózott parancsokkal módosíthat.

Indítás: `cd app && ./dev-mac.sh` (telepített függőségekkel). Megbízható helyi MCP-klienshez az `app/mcp-mac.sh` abszolút útvonalát add meg parancsként; azonos mintaprojektet nyit. Külön projektútvonal megadható a scriptnek, és a nézegetőnek a `PERECIX_PLAN_PROJECT` változóban. A kliensregisztráció és a telepíthető app támogatása még nincs igazolva. Valós építési adatot ne használj a projektkezelés és műszaki ellenőrzés elkészültéig.

Mac fejlesztés: `cd app && npm ci && ./dev-mac.sh` (Node 22 és Tauri/Rust eszközök szükségesek). Offline munkához használható a meglévő helyi build-cache.

- [Perecix](https://perecix.hu/) · [Közös felület](https://github.com/gyorgyreti/perecix-common)
- Jogosult fejlesztőknek: [közös szabályok](https://github.com/gyorgyreti/perecix-internal/blob/main/kozos/szabalyok.md), [Plan projektterv](https://github.com/gyorgyreti/perecix-internal/blob/main/plan/README.md), [fejlesztési napló](https://github.com/gyorgyreti/perecix-internal/blob/main/plan/development-log.md) (privát).

MIT · info@perecix.hu
