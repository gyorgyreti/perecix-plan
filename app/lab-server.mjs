// Independent workbench: no Plan project plugin, no project API or database.
import {createServer} from 'vite';
import {fileURLToPath} from 'node:url';
const server=await createServer({configFile:fileURLToPath(new URL('./lab-vite.config.ts',import.meta.url)),root:fileURLToPath(new URL('.',import.meta.url))});
await server.listen();server.printUrls();
