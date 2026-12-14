import {writeFileSync} from 'node:fs';
import {compileShells} from './compile-shells.mjs';

const {hashes, html} = compileShells();
for (const [mode, markup] of Object.entries(html)) {
  const name = mode === 'legacy' ? 'shell' : 'shell-' + mode;
  const source = `export const shellScriptHashes=${JSON.stringify(hashes)};\nexport default ${JSON.stringify(markup)};\n`;
  writeFileSync('lib/noor/' + name + '.mjs', source);
}
