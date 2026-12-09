import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const srcDomain = path.join(root, 'src', 'domain');
const webDomain = path.join(root, 'web', 'src', 'domain');

fs.mkdirSync(webDomain, { recursive: true });
for (const file of ['types.ts', 'consumption.ts', 'budget-optimizer.ts', 'nl-parser.ts']) {
  const srcPath = path.join(srcDomain, file);
  const dstPath = path.join(webDomain, file);
  if (fs.existsSync(srcPath)) {
    fs.copyFileSync(srcPath, dstPath);
  }
}
console.log('Synced src/domain -> web/src/domain');
