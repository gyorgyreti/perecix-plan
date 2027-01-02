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

### Falak és padlók anyagai MCP-vel

Először olvasd ki a tervet a `get_project` művelettel. A földszint (`ground`) falai a `walls`, a többi tárolt szint falai a `levelWalls` mezőben vannak. Az `apply_commands` művelethez add meg az `expectedProject` és az `expectedRevision` értékét. Egyetlen hiba esetén semmi sem mentődik. Az `undo` az új revízióval az egész köteget visszavonja. A felület csak néző. [Kitalált példa](app/test/material-sample.mjs).

Egy tervben legfeljebb **2000 katalógustárgy** lehet. Az `addObjectGroup` csoportonként 1–500 `addObject` parancsot fogad. Legfeljebb 50 parancs menthető egy revízióban, egyetlen visszavonási lépéssel. A tárolt JSON mérethatára 8 MiB. Az MCP egy kérésének sora legfeljebb 4 MiB, a válasz 32 MiB lehet UTF-8 kódolással. A dokumentumok és a terv többi adata is beleszámítanak.

A `get_project`, az `apply_commands` és az `undo` alapból a teljes tervet adja vissza. A `"summary":true` kapcsolóval csak a tervazonosító, a revízió, a visszavonhatóság és a darabszámok érkeznek. A tárgyak sorrendben lekérhetők a `get_project` művelettel, például `{"page":{"expectedProject":"<handle>","expectedRevision":1,"offset":0,"limit":100}}` az aktuális azonosítóval és revízióval. A nulláról induló eltolást a kapott darabszámmal növeld az `objectCount` eléréséig. Revízióütközéskor kezdd újra a lapozást. Időtúllépés vagy túl nagy válasz után újabb mentés előtt ellenőrizd az összesítést és az érintett tárgyakat. A 250 tárgyra korlátozott régi nézőket frissíteni kell a nagyobb tervek megnyitásához.

- A `setWallFace` egy szint (`levelId`), fal (`wallId`) és oldal (`side`) teljes felületlistáját (`patches`) cseréli. Kívül `outside`, belül `room:<roomId>` az oldal. Egész falhoz mindkét oldalt küldd egy kötegben. A folt anyagát a `finish` adja meg. A `start/end` a fal kezdőpontjától (wall.a) a középvonalon mért távolság íven is, a `bottom/top` a padló feletti magasság egész mm-ben. A kihagyott határok a fal széléig érnek. A későbbi folt takarja a korábbit, a nyílások szabadon maradnak.
- A `setFloorFinish` szintenként és helyiségenként (`roomId`) cseréli a padló `finish` értékét. Mindkét felülethez anyagnév, #RRGGBB szín, minta, szélesség és magasság (10–20000 mm), valamint szög (0–359 fok) kell. A méret egy lapra, téglára, deszkára vagy ismétlődő mintára vonatkozik. Saját MIT-minták az egyszínű, vakolat, kő, tégla, fa, csempe, metrócsempe, laminált és parketta.
- A `setWallLayers` a szint és fal szerkezeti rétegeit (`layers`) cseréli az első felsorolt helyiségtől a túloldal felé. A réteg anyaga (`material`) és szerepe (`role`) szöveg vagy null. A vastagság (`thickness`) pozitív egész mm, állapota (`status`) ismert (known) vagy becsült (estimated). Ismeretlen vastagsághoz null és unknown tartozik. A teljes összegnek egyeznie kell a falvastagsággal, hiányos adatoknál maradnia kell helynek. A program nem feltételez rétegrendet és nem igazol műszaki megfelelést.

Törléshez üres listát, padlóhoz null értéket küldj. Ütköző geometriai változtatás előtt töröld az érintett hozzárendelést. Az alaprajzon színek és csíkok, térben méretarányos minták látszanak. A burkolat nem vastagítja a falat.

```json
{"type":"setWallFace","levelId":"ground","wallId":"room-1:east","side":"room:room-1","patches":[{"start":2500,"end":3900,"bottom":900,"top":1400,"finish":{"material":"Kerámia","color":"#79b6ac","pattern":"subway","width":200,"height":100,"angle":0}}]}
```

### Geometriai jelzések

A 2D és 3D szintnézetben bekapcsolható az ellenőrzés. MCP-n a `validate_project` az expectedProject és expectedRevision mezőket kéri. A commands mentés nélküli előnézetet ad. A clearance a szabad szélesség és a kétoldali megközelítés mélysége milliméterben, alapból 800 mm tervezési becslés. A jelzés nem tiltja a mentést. Az ellenőrzés mintavételezi az ajtóíveket, és a közös magasságban lévő elemeket vizsgálja. Kivétel a puszta érintkezés, az egymásra rakás, a szék és asztal, a mosdó és mosdószekrény, a mosogató és munkalap párosa. A befoglalást külön ellenőrizd. Az útvonalvizsgálat a nyitott ajtótól a helyiség legnagyobb téglalap alakú részének közepéig tartó egyenest legfeljebb 50 mm-enként mintavételezi. A jelzett szélesség a legkisebb mért oldaltávolság kétszerese. Az ajtók megközelítése önmagában nem igazol folytonos akadálymentes útvonalat vagy szabályosságot.

### Séta és szintváltás

- Egyenes közös falra a Nyílászárólabor beltéri fa tolóajtója való. Nyitva a teljes nyílás szabad. A jobb irány a fal A pontjától B felé mutat. A pozitív oldal normálisa (−dy, dx). A választott irányban egy nyílásszélességnyi szabad fal kell. Az ajtót és a kerti kaput az E kezeli.
- A Lépcsőlabor a rámpát az `upsertStaircase` paranccsal és `mode: "ramp"` mezővel adja át. A lejtést a magasságkülönbség és az egyenes, illetve íves szakaszok összhossza határozza meg. A pihenő vízszintes. Azonos járási zónában közvetlenül járható, szintek között az F indítja a vezetett áthaladást. Az opcionális `openingGuard` az emeleti nyílást védi. A 0. él az alsó vég keresztéle, majd a fokok korlátélei következnek. A kihagyott élek sorszáma az `omit` listába kerül. Fordulóknál külön ellenőrizd a kiosztást.
- Az emelőplatform a szinteket összekötő lépcső `platform` mezőjével adható meg. A P indítja a vezetett utazást. A felhajtható lap, a sín és a terhelési adat szemléltető jellegű.
- A lift mintája az `upsertLift` parancsot használja. A megállók a főépület szintazonosítói. Az akna közepét és külső méreteit, a kabin belméreteit, a süllyesztést és a fejmagasságot milliméterben add meg. E hívja a liftet. Beszállás után R vált célszintet, E indít. Ajtónyitás után sétálj ki. Ellenőrizd az aknát a falakhoz, a tetőhöz, a berendezéshez és a többi nyíláshoz képest.
- A süllyesztett téglalap alakú medencék helye a `terrain.pools` lista. A régi katalógusobjektum külön marad. Szabad peremnél E a belépés és a kilépés, WASD a felszíni úszás. A középpont, X irányú szélesség, Y irányú hossz, abszolút peremmagasság, peremtől mért mélység és vízszintkülönbség milliméterben értendő. A kivágás helyét hagyd szabadon.
- Projektjegyzékkel használható MCP-eszközök a `list_projects`, `create_project`, `select_project` és `project_image`. Váltáshoz és létrehozáshoz az aktuális generáció és az aktív azonosító kell. Váltáshoz és képhez a célprojekt azonosítója, handle értéke és revíziója is szükséges. A helyi PNG egy szint egyszerűsített, párhuzamos vetülete, 1200 mm-en metszett falakkal. Az élő kamerát nem használja és nem módosítja.

A méreteket, a megállókat, az átfedéseket, a terhelést és az alkalmazandó követelményeket külön ellenőrizni kell.

### Beltéri süllyesztett medence

A főépület földszintjén, pincéjében vagy emeletén válassz helyiséget. A perem a helyiség padlószintjét követi. A példában minden méret milliméterben értendő. Az x és y a középpont, a szélesség és a hossz külső méret, a mélység a peremtől a medencefenékig tart. A víz 120 mm-rel a perem alatt van. Hagyj helyet alul a teknőnek a 80 mm-es aljzattal együtt, a pozitív y oldal közepén pedig 750 mm-t a létránál.

```json
{"type":"upsertIndoorPool","pool":{"id":"spa","levelId":"ground","roomId":"hall","x":4500,"y":3600,"width":4800,"length":3600,"depth":1500,"freeboard":120}}
```

A Belső séta kezdőpontjai közül válaszd a Beltéri medencét. A létránál az E beléptet, a WASD az úszást vezérli. A létrához visszatérve az E kivezet. Törléshez használd a `{"type":"removeIndoorPool","id":"spa"}` parancsot. A geometriai ellenőrzés óvatos becslés. A tartószerkezet és a vízszigetelés külön vizsgálatot igényel.
