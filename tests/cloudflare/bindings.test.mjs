import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

function bindings(file) {
  const { config, error } = ts.parseConfigFileTextToJson(
    file,
    readFileSync(new URL('../../' + file, import.meta.url), 'utf8')
  );
  assert.equal(error, undefined);
  return config;
}

test('Pages aliases and the paper schedule share the same DB and object store', () => {
  const pages = bindings('wrangler.showcase.jsonc');
  const schedule = bindings('wrangler.reduction.jsonc');
  for (const [group, names, key] of [
    ['d1_databases', ['DB', 'NOOR_DB'], 'database_id'],
    ['r2_buckets', ['BUCKET', 'NOOR_UPLOADS'], 'bucket_name'],
  ]) {
    assert.deepEqual(pages[group].map((entry) => entry.binding).sort(), names);
    assert.deepEqual(
      schedule[group].map((entry) => entry.binding),
      [names[0]]
    );
    const resource = schedule[group][0][key];
    assert.ok(resource);
    for (const entry of pages[group]) assert.equal(entry[key], resource);
  }
});
