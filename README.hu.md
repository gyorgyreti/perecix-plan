# Perecix Plan

[English](README.md)

A Perecix Plan egy tervezett, helyben működő lakás- és családiház-tervező, összekapcsolt 2D és 3D nézettel, valamint külső AI-vezérléssel MCP-n keresztül. Nem hitelesített mérnöki tervezőprogram.

**Állapot:** fejlesztői előnézet, nyilvános kiadás még nincs. A nézegetőn geometria nem szerkeszthető. A Mac fejlesztői script privát SQLite-mintát nyit meg, amelyet külső MCP-kliens validált, revíziózott parancsokkal módosíthat.

Indítás: `cd app && ./dev-mac.sh` (telepített függőségekkel). Megbízható helyi MCP-klienshez az `app/mcp-mac.sh` abszolút útvonalát add meg parancsként; azonos mintaprojektet nyit. Külön projektútvonal megadható a scriptnek, és a nézegetőnek a `PERECIX_PLAN_PROJECT` változóban. A kliensregisztráció és a telepíthető app támogatása még nincs igazolva. Valós építési adatot ne használj a projektkezelés és műszaki ellenőrzés elkészültéig.

Mac fejlesztés: `cd app && npm ci && ./dev-mac.sh` (Node 22 és Tauri/Rust eszközök szükségesek). Offline munkához használható a meglévő helyi build-cache.

A csatlakoztatott Macen dolgozó chatasszisztensnek az `app/dot-mac.sh read` az MCP-n keresztül olvassa a tervet, és ellenőrzi a nézegetővel való egyezést. A `tools` művelet a sémákat listázza. Az `apply` és `undo` JSON-t vár a standard bemeneten, a friss olvasásból kapott pontos `expectedProject` és `expectedRevision` mezőkkel (apply esetén `commands` is). Másik projektet vagy elavult revíziót elutasít. Nincs külső API vagy nyilvános hálózati végpont.

Az MCP `get_opening_catalog` eszköze és az `app/dot-mac.sh openings` mintákat ad. Az `addOpening` és az `updateOpening` milliméterben dolgozik. Az `operation` teljes egészében cserélhető. A `documents` HTTPS-hivatkozásokat tárol, a dokumentumokat és a termékegyezést nem ellenőrzi.

- [Perecix](https://perecix.hu/) · [Közös felület](https://github.com/gyorgyreti/perecix-common)
- Jogosult fejlesztőknek: [közös szabályok](https://github.com/gyorgyreti/perecix-internal/blob/main/kozos/szabalyok.md), [Plan projektterv](https://github.com/gyorgyreti/perecix-internal/blob/main/plan/README.md), [fejlesztési napló](https://github.com/gyorgyreti/perecix-internal/blob/main/plan/development-log.md) (privát).

MIT · info@perecix.hu

Az Objektumlabor indítása: `cd app && ./lab-mac.sh`; helyi cím `http://127.0.0.1:14784/lab.html`. Az MCP `get_object_catalog` és `dot-mac.sh objects` katalógusolvasást, az `addObject`, `replaceObject`, `removeObject` revíziózott tervmódosítást biztosít. A labor nem ír a projektre.
