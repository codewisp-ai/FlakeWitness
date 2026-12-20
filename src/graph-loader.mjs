import { readFileSync, realpathSync, statSync, writeSync } from 'node:fs';
import { relative, sep, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = realpathSync(process.cwd());
let files = 0;
let bytes = 0;

// Node calls this hook while linking, including cycles and re-exports.
// Use fd 1 synchronously so the parent receives records before the sentinel exits.
export async function load(url, context, nextLoad) {
  if (url.startsWith('file:')) {
    const path = realpathSync(fileURLToPath(url));
    const name = relative(root, path);
    if (isAbsolute(name) || name === '..' || name.startsWith('..' + sep)) {
      throw Error('Import outside project');
    }
    const stat = statSync(path);
    bytes += stat.size;
    if (!stat.isFile() || ++files > 256 || bytes > 16 * 1024 * 1024) {
      throw Error('Import graph exceeds limits');
    }
    const digest = createHash('sha256').update(readFileSync(path)).digest('hex');
    writeSync(1, JSON.stringify([name.split(sep).join('/'), digest]) + '\n');
  }
  return nextLoad(url, context);
}
