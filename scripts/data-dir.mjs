// Prints the absolute path of the data folder (used by secure-data-folder.bat).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, '.env');
const m = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').match(/^\s*GYM_OS_DATA_DIR\s*=\s*"?([^"\r\n]*)"?\s*$/m) : null;
console.log(path.resolve(root, process.env.GYM_OS_DATA_DIR || (m && m[1].trim()) || './gym-os-data'));
