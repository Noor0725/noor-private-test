// Creates a new local compatible maintenance checkout. Never edits the source or a database.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const dest = path.resolve(root, '../NOOR_v0.5.3_r2_platform_maintenance');
if (process.argv.length !== 2 || fs.existsSync(dest))
  throw Error('Maintenance destination must be new; no overwrite permitted.');
const include = [
  '.gitignore',
  '.npmrc',
  'AGENT_REPORTING.md',
  'STATUS_REPORTING.md',
  'PLATFORM_ADAPTATION.md',
  'README.md',
  'app',
  'cloudflare-env.d.ts',
  'components',
  'components.json',
  'db',
  'drizzle',
  'drizzle.config.ts',
  'eslint.config.mjs',
  'examples',
  'hooks',
  'lib',
  'next.config.ts',
  'noor-shell.html',
  'package-lock.json',
  'package.json',
  'postcss.config.mjs',
  'public',
  'scripts',
  'src',
  'status-migrations',
  'tests',
  'tsconfig.json',
  'vendor',
  'vite.config.ts',
  'worker',
];
fs.mkdirSync(dest, { mode: 0o700 });
if (fs.existsSync(path.join(root, '.openai'))) include.push('.openai');
for (const name of include)
  fs.cpSync(path.join(root, name), path.join(dest, name), {
    recursive: true,
    errorOnExist: true,
    force: false,
    filter: (p) => {
      if (fs.lstatSync(p).isSymbolicLink()) throw Error('Source symlink refused');
      return true;
    },
  });
fs.writeFileSync(
  path.join(dest, 'lib/noor/write-policy.mjs'),
  '// Compile-time maintenance guard; cannot be disabled by a request.\nexport const READ_ONLY_MAINTENANCE = true;\n'
);
// Run the maintenance contract on this copy. The ordinary platform suite
// provisions mutable fixtures and runs on the original checkout in CI.
const p = JSON.parse(fs.readFileSync(path.join(dest, 'package.json'), 'utf8'));
p.version = '0.5.3-r2-platform-maintenance';
p.scripts = {
  'build:shell': 'node scripts/build-shell.mjs',
  pretest: p.scripts.pretest,
  test: 'NOOR_EXPECT_MAINTENANCE=1 node --test tests/maintenance/*.test.mjs tests/maintenance-only/*.test.mjs tests/closure/maintenance.test.mjs tests/platform/shared-db.test.mjs',
  build: p.scripts.build,
};
fs.writeFileSync(path.join(dest, 'package.json'), JSON.stringify(p, null, 2) + '\n');
const lock = JSON.parse(fs.readFileSync(path.join(dest, 'package-lock.json'), 'utf8'));
lock.version = p.version;
lock.packages[''].version = p.version;
fs.writeFileSync(path.join(dest, 'package-lock.json'), JSON.stringify(lock, null, 2) + '\n');
fs.writeFileSync(
  path.join(dest, 'README.md'),
  '# NOOR v0.5.3 r2 部署适配只读维护候选\n\n状态适配器使用既有 DB 中的 noor_status_events / noor_status_heads，采用 drizzle/0002_status_tables.sql 追加迁移；客户业务表不变。编译维护开关拒绝客户写入、来源提交、队列重试与恢复。状态及工作区仍分别导出，物理库共用不代表互相写入。\n\n本地合成验收，未部署，未应用生产迁移，未使用真实密钥。HOSTED_STATUS_ENABLED 保持 false；启用状态服务仍需另行批准。详见 PLATFORM_ADAPTATION.md。\n'
);
fs.mkdirSync(path.join(dest, 'qa'), { mode: 0o700 });
if (fs.existsSync(path.join(root, 'node_modules')))
  fs.symlinkSync(fs.realpathSync(path.join(root, 'node_modules')), path.join(dest, 'node_modules'), 'dir');
process.stdout.write(
  JSON.stringify({ created: dest, readOnly: true, dataCopied: false, credentialsCopied: false }) + '\n'
);
