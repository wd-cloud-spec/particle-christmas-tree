import { copyFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';

const source = resolve('dist/index.html');
const destination = resolve('christmas-tree.html');

await copyFile(source, destination);

const { size } = await stat(destination);
console.log(`\n✓ 单文件已生成: christmas-tree.html (${(size / 1024).toFixed(0)} KB)`);
console.log('  可直接双击离线打开，或发给朋友。\n');
