import { writeFileSync } from 'node:fs'; import { bust } from '../client/src/art.js';
writeFileSync(new URL('../client/public/icon.svg', import.meta.url), bust(0).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
