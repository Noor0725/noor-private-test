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
    const shared = pages[group].filter((entry) =>
      group !== 'r2_buckets' || entry.binding !== 'NOOR_PPT_ASSETS');
    assert.deepEqual(shared.map((entry) => entry.binding).sort(), names);
    assert.deepEqual(
      schedule[group].map((entry) => entry.binding),
      [names[0]]
    );
    const resource = schedule[group][0][key];
    assert.ok(resource);
    for (const entry of shared) assert.equal(entry[key], resource);
  }
});

test('Only Pages can use the separate private material bucket', () => {
  const pages = bindings('wrangler.showcase.jsonc');
  const schedule = bindings('wrangler.reduction.jsonc');
  const resources = pages.r2_buckets.filter(b=>b.binding==='NOOR_PPT_ASSETS');
  assert.deepEqual(resources,[{binding:'NOOR_PPT_ASSETS',bucket_name:'noor-ppt-materials'}]);
  for (const item of [...pages.r2_buckets,...schedule.r2_buckets]) {
    if (item !== resources[0]) assert.notEqual(item.bucket_name,resources[0].bucket_name);
  }
});
