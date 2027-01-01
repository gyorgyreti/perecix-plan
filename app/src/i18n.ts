export type Language = 'hu' | 'en';
export const copy = {
  hu: {
    nav: 'Tervező navigáció', workspace: 'Munkaterület', view2d: '2D alaprajz', view3d: '3D nézet',
    settings: 'Beállítások', preview: 'Fejlesztői előnézet', noProject: 'Még nincs megnyitott projekt',
    start2d: 'Az alaprajz helye', start3d: 'A térmodell helye',
    hint2d: 'A falak, helyiségek és méretek a következő fejlesztési lépésben érkeznek.',
    hint3d: 'A 3D nézet ugyanazt az épületmodellt fogja megjeleníteni.',
    language: 'Nyelv', theme: 'Téma', light: 'Világos', dark: 'Sötét',
    local: 'Helyi fejlesztői alkalmazás', unimplemented: 'A tervezőmotor és az MCP még nincs csatlakoztatva.',
  },
  en: {
    nav: 'Planning navigation', workspace: 'Workspace', view2d: '2D floor plan', view3d: '3D view',
    settings: 'Settings', preview: 'Development preview', noProject: 'No project open yet',
    start2d: 'Floor plan workspace', start3d: 'Spatial model workspace',
    hint2d: 'Walls, rooms and dimensions will arrive in the next development step.',
    hint3d: 'The 3D view will display the same building model.',
    language: 'Language', theme: 'Theme', light: 'Light', dark: 'Dark',
    local: 'Local development application', unimplemented: 'The design engine and MCP are not connected yet.',
  },
} as const;
