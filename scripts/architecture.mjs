import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path/posix';
import ts from 'typescript';

const sources = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
  encoding: 'utf8',
})
  .split('\0')
  .filter(
    (file) => /\.(?:[cm]?[jt]sx?|css)$/.test(file) && !/^(?:dist-showcase|vendor)\/|\/vendor\//.test(file)
  )
  .sort();
// The shell and built Worker are created after checkout. Model these as leaves.
const generated = [
  'lib/noor/shell.mjs',
  'lib/noor/shell-static.mjs',
  'lib/noor/shell-dynamic.mjs',
  'dist-showcase/_worker.js',
];
const shared = new Set(
  [
    'agent-spec',
    'agent-work',
    'business-categories',
    'input-context',
    'local-files',
    'library-terms',
    'manifest-format',
    'order-policy',
    'order-templates',
    'presentation-guidance',
    'presentation-order',
    'paper-reduction',
    'personal-schema',
    'personal-workspace',
    'project-rounds',
    'project-route',
    'sha256-stream',
    'upload-contract',
    'workflow-model',
    'workspace-model',
  ].map((name) => 'public/js/' + name + '.js')
);
const violations = [];
const server = (file) => /^(?:lib|worker|app|db)\//.test(file);
const client = (file) => file.startsWith('public/');
const isRuntime = (file) => server(file) || client(file);
const graph = new Map(sources.map((file) => [file, new Set()]));
for (const name of generated) graph.set(name, new Set());
const unresolved = [],
  computed = [],
  packages = {},
  bodies = new Map();
const extensions = ['', '.ts', '.tsx', '.js', '.mts', '.mjs', '.cjs', '.d.ts', '/index.ts', '/index.js'];
function dependency(from, specifier) {
  if (!specifier.startsWith('.') && !specifier.startsWith('@/')) {
    if (client(from) && (specifier.startsWith('node:') || shared.has(from))) {
      violations.push('Unexpected package in browser/domain: ' + from + ' -> ' + specifier);
    }
    (packages[specifier] ??= []).push(from);
    return;
  }
  specifier = specifier.split('?')[0];
  const base = specifier.startsWith('@/') ? specifier.slice(2) : path.join(path.dirname(from), specifier);
  const candidates = extensions.map((suffix) => base + suffix);
  candidates.push(base.replace(/\.mjs$/, '.mts'), base.replace(/\.js$/, '.ts'));
  const target = candidates.find((name) => graph.has(name));
  if (target) graph.get(from).add(target);
  else if (shared.has(from) || server(from) || (!base.includes('/vendor/') && !base.startsWith('vendor/')))
    unresolved.push([from, specifier]);
}

for (const file of sources) {
  const text = readFileSync(file, 'utf8');
  if (file.endsWith('.css')) {
    for (const [, spec] of text.matchAll(/@import\s+(?:url\()?["']([^"']+)/g)) dependency(file, spec);
    continue;
  }
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  function visit(node) {
    if (
      shared.has(file) &&
      ts.isIdentifier(node) &&
      ['window', 'document', 'localStorage', 'sessionStorage', 'fetch', 'indexedDB'].includes(node.text)
    ) {
      violations.push('Browser or transport in shared module: ' + file + ' -> ' + node.text);
    }
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      dependency(file, node.moduleSpecifier.text);
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require'))
    ) {
      const spec = node.arguments[0];
      if (spec && ts.isStringLiteralLike(spec)) dependency(file, spec.text);
      else if (spec && ts.isTemplateExpression(spec) && spec.head.text.includes('?'))
        dependency(file, spec.head.text);
      else {
        computed.push([file, node.getText(tree)]);
        // The letter cover receives the content-addressed connect entry from the build.
        if (file === 'public/connect/letter-cover.js' && spec?.getText(tree) === 'entry')
          dependency(file, './connect.js');
        else if (isRuntime(file)) violations.push('Unresolved runtime import in ' + file);
      }
    }
    if (
      (ts.isFunctionDeclaration(node) || ts.isArrowFunction(node) || ts.isFunctionExpression(node)) &&
      node.body &&
      !/^(?:tests|src\/test)\//.test(file)
    ) {
      const body = node.body.getText(tree).trim();
      if (body.length >= 65) {
        if (!bodies.has(body)) bodies.set(body, []);
        bodies
          .get(body)
          .push(
            file +
              ':' +
              (node.name?.getText(tree) ||
                node.parent.name?.getText(tree) ||
                tree.getLineAndCharacterOfPosition(node.getStart()).line + 1)
          );
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
}

// HTML entry points and the extra browser entries introduced by the two builds.
const entries = {};
for (const html of ['noor-shell.html', 'public/connect/index.html', 'public/public-submit.html']) {
  if (!existsSync(html)) continue;
  const base = html === 'noor-shell.html' ? 'public' : path.dirname(html);
  const markup = readFileSync(html, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const roots = new Set();
  for (const [tag] of markup.matchAll(/<(?:script|link|meta)\b[^>]*>/gi)) {
    for (const [, url] of tag.matchAll(
      /\s(?:src|href|data-(?:static|dynamic)-css)\s*=\s*["']([^"'?#]+\.(?:m?js|css))(?:[?#][^"']*)?["']/gi
    )) {
      if (/^(?:[\w+.-]+:|\/\/)/.test(url)) continue;
      roots.add(path.join(url.startsWith('/') ? 'public' : base, url));
    }
  }
  entries[html] = [...roots].sort();
}
if (existsSync('scripts/compile-shells.mjs'))
  entries['scripts/compile-shells.mjs'] = ['public/js/boot-dynamic.js', 'public/js/boot-static.js'];
if (existsSync('scripts/build-visual-cache.mjs'))
  entries['scripts/build-visual-cache.mjs'] = ['public/js/visual-cache-sw-runtime.js'];
if (existsSync('scripts/build-showcase.mjs'))
  entries['scripts/build-showcase.mjs'] = ['public/connect/letter-cover.js'];
const reachable = new Set();
for (const [from, roots] of Object.entries(entries))
  for (const root of roots) {
    if (root.includes('/vendor/')) continue;
    if (!graph.has(root)) unresolved.push([from, root]);
    else reachable.add(root);
  }
for (const from of reachable) for (const target of graph.get(from)) reachable.add(target);
const orphans = sources.filter((file) => client(file) && !reachable.has(file));
for (const file of orphans) violations.push('Unreachable browser source: ' + file);

// Each strongly connected component is reported once, including self-imports.
const seen = new Map(),
  low = new Map(),
  stack = [],
  active = new Set(),
  cycles = [];
function visitComponent(file) {
  seen.set(file, seen.size);
  low.set(file, seen.get(file));
  stack.push(file);
  active.add(file);
  for (const target of graph.get(file)) {
    if (!seen.has(target)) {
      visitComponent(target);
      low.set(file, Math.min(low.get(file), low.get(target)));
    } else if (active.has(target)) low.set(file, Math.min(low.get(file), seen.get(target)));
  }
  if (low.get(file) !== seen.get(file)) return;
  const component = [];
  do {
    const member = stack.pop();
    component.push(member);
    active.delete(member);
  } while (component.at(-1) !== file);
  if (component.length > 1 || graph.get(file).has(file)) cycles.push(component.sort());
}
for (const file of sources) if (!seen.has(file)) visitComponent(file);
const duplicateBodies = [...bodies.values()].filter((group) => group.length > 1);
const edges = Object.fromEntries([...graph].map(([file, dependencies]) => [file, [...dependencies].sort()]));

for (const [file, targets] of graph) {
  for (const target of targets) {
    if (
      (shared.has(file) && !shared.has(target)) ||
      (client(file) && !client(target)) ||
      (server(file) && client(target) && !shared.has(target)) ||
      (isRuntime(file) && /^(?:scripts|tests|src\/test)\//.test(target)) ||
      (file.startsWith('lib/') && /^(?:worker|app)\//.test(target))
    ) {
      violations.push('Forbidden dependency: ' + file + ' -> ' + target);
    }
  }
}
for (const group of cycles) violations.push('Cycle: ' + group.join(', '));
for (const [file, spec] of unresolved) violations.push('Missing module: ' + file + ' -> ' + spec);
const summary = {
  sources: sources.length,
  edges: [...graph.values()].reduce((n, v) => n + v.size, 0),
  cycles: cycles.length,
  orphans: orphans.length,
  unresolved: unresolved.length,
  duplicates: duplicateBodies.length,
};
if (process.argv.includes('--json')) {
  console.log(
    JSON.stringify(
      {
        summary,
        entries,
        orphans,
        edges,
        shared: [...shared],
        generated,
        cycles,
        computed,
        unresolved,
        packages,
        duplicateBodies,
        violations,
      },
      null,
      2
    )
  );
} else {
  console.log(summary);
  for (const message of violations) console.error(message);
}
if (violations.length) process.exitCode = 1;
