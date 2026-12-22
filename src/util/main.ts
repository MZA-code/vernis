import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/**
 * True when the module `url` is the script Node was started with. `import.meta.url` is a real path,
 * while `process.argv[1]` may be a link: the `node_modules/.bin` entry of an installed package, or
 * the junction of `npm link` on Windows (A-001, D-069).
 */
export function isMain(url: string, script: string | undefined = process.argv[1]): boolean {
  if (script === undefined) return false;
  if (url === pathToFileURL(script).href) return true;
  try {
    return url === pathToFileURL(realpathSync(script)).href;
  } catch {
    return false;
  }
}
