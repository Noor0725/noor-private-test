import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

test('compatibility registry accounts for every archive and ignores unrelated local snapshots', () => {
  const { visual, pages } = JSON.parse(readFileSync('scripts/compat/releases.json', 'utf8'));
  const archives = [...Object.keys(visual), ...Object.keys(pages)].map((k) => k + '.tar.gz');
  assert.deepEqual(
    archives.sort(),
    readdirSync('scripts/compat')
      .filter((f) => f.endsWith('.tar.gz'))
      .sort()
  );
  const dir = 'dist-showcase/noor-visual/';
  const releases = readdirSync(dir);
  for (const id of Object.keys(visual)) assert.ok(releases.includes(id), id);
  const current = releases.filter((id) => !visual[id] && !pages['pages-' + id]);
  assert.equal(current.length, 2, 'one source release and one runtime bundle');
  assert.deepEqual(
    current.map((id) => !!JSON.parse(readFileSync(dir + id + '/manifest.json', 'utf8')).runtimeShell).sort(),
    [false, true]
  );
});

test('the last published workspace and its lazy letter imports remain byte compatible', () => {
  const expected = {
    'assets/library/zh-styles-ba2dc7d8.docx': 'ba2dc7d8cdb05db72c2d0fece4e5ac2dd1beb1a0fdbcc743133ddf7cc18bc6e8',
    'assets/library/bilingual-styles-eb8dffa8.docx': 'eb8dffa886b2beb271033d9308da6209cbd519ff48c19c3abd9ca768d9af3d67',
    'assets/library/seats-49e85680.pptx': '49e856806c1944a03283a3aeb254a61e6ca96c2cdc750cfd1cb5575e1fa00b1f',
    'noor-visual/9d2ef49158c06f1c3c584901/analogue.otf': 'debedf5471090f6217d7f0e329093b61668e975b7502214df58e1c8553309710',
    'noor-visual/9d2ef49158c06f1c3c584901/chapter-fonts.css': '5f09fe8e15534eeec74be6c28747349b50110d2219ec183638883b654d6b2620',
    'noor-visual/9d2ef49158c06f1c3c584901/manifest.json': '500175cab78e5226aaf8c8c64539d93b3c12808135192de73a1215edfe4623bf',
    'noor-visual/9d2ef49158c06f1c3c584901/workspace.css': 'c4e9c18ebf72e13382300c00026ea6748d8f33c7f2f2cc743b9536078ca6bc09',
    'noor-visual/9d2ef49158c06f1c3c584901/workspace.js': '13b7129f21b5516543090fe50b44556d7cfccd068e8a9af49cc4b89ef30e939b',
    'noor-visual/2965366fe5e2ec51c47e26c6/analogue.otf': 'debedf5471090f6217d7f0e329093b61668e975b7502214df58e1c8553309710',
    'noor-visual/2965366fe5e2ec51c47e26c6/chapter-fonts.css': '20cb7aceb3f136e46a59ec0154de686fb4506c487b73729a5ade19fe2b49baaa',
    'noor-visual/2965366fe5e2ec51c47e26c6/manifest.json': '20695a67ecded3702f2a8f3698a56723747049616ab220a5629b3a81053ee2b2',
    'noor-visual/2965366fe5e2ec51c47e26c6/workspace.css': '18deafe3d9b9668e818d1089605f15ab78d30d3bbac3cf4aadf26a9e012bc91c',
    'noor-visual/2965366fe5e2ec51c47e26c6/workspace.js': '9c6569bf7e77312b3dc9a68290b8791947567626f65087ad2da5e495603a8b7f',
    'connect/bundles/chunk-T7KLBV5U.js': '18e70f621e80157c669b6dac4904bb0fb260ab524b8e82a3f3eac21a53d31a92',
    'connect/bundles/connect-MENIOGAN.js': 'ff13363c9714883a6e734f2461920a8df74d1514b498fb2430a479840e28b118',
    'connect/bundles/chunk-X7ESNY4W.js': '8e2bdc0fe64461aea087d2074f0f32c964a879c8dd8b273d1e984ea1c3de8790',
    'noor-visual/8f34dccc0401590fe8089631/analogue.otf': 'debedf5471090f6217d7f0e329093b61668e975b7502214df58e1c8553309710',
    'noor-visual/8f34dccc0401590fe8089631/chapter-fonts.css': '20cb7aceb3f136e46a59ec0154de686fb4506c487b73729a5ade19fe2b49baaa',
    'noor-visual/8f34dccc0401590fe8089631/manifest.json': 'ff62244b15dfa75890d23d6811b8cc44febd6f8bbc0495cb189a74716e9d0ac3',
    'noor-visual/8f34dccc0401590fe8089631/workspace.css': 'ffcb315b071bc0114623ce6dd9a4ffbb0f9545acdb9cae7f9b60aa69858107aa',
    'noor-visual/8f34dccc0401590fe8089631/workspace.js': '96ad4075fee604b3fdd2ff43da8911fa3ae1302ca5333153ad0980f205a4b462',
    'noor-visual/ce239eac7da8d9b42b07dd75/analogue.otf': 'debedf5471090f6217d7f0e329093b61668e975b7502214df58e1c8553309710',
    'noor-visual/ce239eac7da8d9b42b07dd75/chapter-fonts.css': '20cb7aceb3f136e46a59ec0154de686fb4506c487b73729a5ade19fe2b49baaa',
    'noor-visual/ce239eac7da8d9b42b07dd75/manifest.json': 'e7ee21d1d4fd65511f8063eaf2fdc9280ef0afc6a60c3f606b2ea7b2a7f42607',
    'noor-visual/ce239eac7da8d9b42b07dd75/workspace.css': 'ffcb315b071bc0114623ce6dd9a4ffbb0f9545acdb9cae7f9b60aa69858107aa',
    'noor-visual/ce239eac7da8d9b42b07dd75/workspace.js': 'ecb55a3ce36a365737312548b60bbb50be3af57eae20364094cfbcd29221e3ee',
    'noor-visual/e8e46f0058fee1a5eeb5467b/analogue.otf': 'debedf5471090f6217d7f0e329093b61668e975b7502214df58e1c8553309710',
    'noor-visual/e8e46f0058fee1a5eeb5467b/chapter-fonts.css': '20cb7aceb3f136e46a59ec0154de686fb4506c487b73729a5ade19fe2b49baaa',
    'noor-visual/e8e46f0058fee1a5eeb5467b/manifest.json': 'd448c38abfc04dc1c54d79af1b3ab1d372866751cef53b8e2585986c55d93c32',
    'noor-visual/e8e46f0058fee1a5eeb5467b/workspace.css': 'f22d6e86fbd24e8159de5d49e520289164813600dcee42cc6919ed3d9f6ac286',
    'noor-visual/e8e46f0058fee1a5eeb5467b/workspace.js': '22db5d9eacfd70063c0aa7f1aa2183456d8f9a298b7dfbedae993d803aa3e87b',
    'connect/bundles/chunk-XNTL6ICA.js': 'be73ae9b15634ba62f152555399cf38381d24cedb64bd1f9c3d6b016dac13e71',
    'connect/bundles/chunk-3Y6X5JYB.js': '510693f3cc259e8370aeb1370af8857ddf28dbaed90a6a04fac10f886c1fce9a',
    'connect/bundles/connect-B3MNLNVK.js': 'cbd7a9a0c6b72c5492b2ab6032cfa2ad87e5f6d04af37af3f312882d038e5b26',
    'noor-visual/2e2d4260c5615d7e36ebbd92/analogue.otf': 'debedf5471090f6217d7f0e329093b61668e975b7502214df58e1c8553309710',
    'noor-visual/2e2d4260c5615d7e36ebbd92/chapter-fonts.css': '20cb7aceb3f136e46a59ec0154de686fb4506c487b73729a5ade19fe2b49baaa',
    'noor-visual/2e2d4260c5615d7e36ebbd92/manifest.json': '9c156e8392103dc31a43cf101df43f28d9bbd7de657742105d579443b2a1986f',
    'noor-visual/2e2d4260c5615d7e36ebbd92/workspace.css': 'f22d6e86fbd24e8159de5d49e520289164813600dcee42cc6919ed3d9f6ac286',
    'noor-visual/2e2d4260c5615d7e36ebbd92/workspace.js': 'd034a27d04e97e09059a07f03fa6dbc54c5d7b48ad8e8d187cb7c3f48b79402d',
    'noor-visual/eedf31200a353c5f513b2975/chapter-fonts.css': '20cb7aceb3f136e46a59ec0154de686fb4506c487b73729a5ade19fe2b49baaa',
    'noor-visual/eedf31200a353c5f513b2975/manifest.json': 'e9f491563051fed931fe7681cc7bc9c834d1319bbfeee5a33a90a996b161b6a1',
    'noor-visual/eedf31200a353c5f513b2975/workspace.css': '431bcfb91e186f0510d89b5e624cf1bf202db7a351d0304aca69bdb2ecb0cd23',
    'noor-visual/eedf31200a353c5f513b2975/workspace.js': '165bde8a75eb753d4e713580ebd0c408cdf247880077ed86b4054016cb0f403e',
    'noor-visual/5c8409da66a419a79c303940/chapter-fonts.css': '20cb7aceb3f136e46a59ec0154de686fb4506c487b73729a5ade19fe2b49baaa',
    'noor-visual/5c8409da66a419a79c303940/manifest.json': '9c32883c1ed089df4534b1e3b0d69592c8533bee1fd6999deab6c4e201fce702',
    'noor-visual/5c8409da66a419a79c303940/workspace.css': '431bcfb91e186f0510d89b5e624cf1bf202db7a351d0304aca69bdb2ecb0cd23',
    'noor-visual/5c8409da66a419a79c303940/workspace.js': '84af81742d56cb174436cc2d2d4bd8dff604b841d4b3e424c21cea9e4df41bb6',
    'noor-visual/b346da5e9dc9adc173fed68a/cache-runtime.js': 'eb17e17f26d2a8bf9941a491811760dc4df88f01ecab83d41fc52bedebb08221',
    'noor-visual/b346da5e9dc9adc173fed68a/chapter-fonts.css': '20cb7aceb3f136e46a59ec0154de686fb4506c487b73729a5ade19fe2b49baaa',
    'noor-visual/b346da5e9dc9adc173fed68a/manifest.json': '2a97f2b930272a0ace59ba8acddef19104a62a094811c1bc64e0125ccc605887',
    'noor-visual/b346da5e9dc9adc173fed68a/workspace.css': '431bcfb91e186f0510d89b5e624cf1bf202db7a351d0304aca69bdb2ecb0cd23',
    'noor-visual/b346da5e9dc9adc173fed68a/workspace.js': '207f7d63018dd2cb604230284bdfe68528e5bed491d494ff224efb6f391bef4d',
    'noor-visual/a007483940ffb9540c1d9d6d/cache-runtime.js': 'eb17e17f26d2a8bf9941a491811760dc4df88f01ecab83d41fc52bedebb08221',
    'noor-visual/a007483940ffb9540c1d9d6d/chapter-fonts.css': '20cb7aceb3f136e46a59ec0154de686fb4506c487b73729a5ade19fe2b49baaa',
    'noor-visual/a007483940ffb9540c1d9d6d/manifest.json': '7886872e8886ac02ae1cffe721a97aaed9cbdbb1f9c17471e48f6119c6284c80',
    'noor-visual/a007483940ffb9540c1d9d6d/workspace.css': '94f869ff052e61df4191775fcebe2385640141786aad3ed61384b374939da70c',
    'noor-visual/a007483940ffb9540c1d9d6d/workspace.js': '253c439f6040cf9cd07b5e0f6a35345f82d80cf1b520850dce9b5c3d580ec0a6',
    'connect/bundles/chunk-EO2BQ22H.js': 'b11195f8b6b9e3ca28e1a6f2f86857550b45d72ccfbafcda3d4d6ba30d9bd45c',
    'connect/bundles/chunk-TCRTWNO2.js': '984dc57998e797154e9d9979b2e265cf354100037a9a24ce200f72da7f9b8abd',
    'connect/bundles/chunk-TSQL4RFO.js': 'cfb032c760b959143e8df49064b568d8f0e3060196ba90e789e7c30f9b58c9aa',
    'connect/bundles/chunk-V4FG5Z42.js': '6dd2b68211892af8e812a4bc8ff26beca0b5ccc33f308ed9e1f5d25a62a75422',
    'connect/bundles/connect-BX5IJPXJ.js': '838ed4814b29bfa72266310c41bdac9c5105616568a0d284a97b56b826460e73',
    'noor-visual/a3c0a0f624d7406413655083/cache-runtime.js':
      'eb17e17f26d2a8bf9941a491811760dc4df88f01ecab83d41fc52bedebb08221',
    'noor-visual/a3c0a0f624d7406413655083/chapter-fonts.css':
      '20cb7aceb3f136e46a59ec0154de686fb4506c487b73729a5ade19fe2b49baaa',
    'noor-visual/a3c0a0f624d7406413655083/demo-motion.js':
      'e34d981d657f250c9d15cdddb36c1343ea664d5b069e442f6e77a235c33de43a',
    'noor-visual/a3c0a0f624d7406413655083/manifest.json':
      '1ad83db95e81261bd6e1132dcc1126e6b2805e46e3f2459c91d0af74e716ea52',
    'noor-visual/a3c0a0f624d7406413655083/workspace.css':
      '499a9f29d080b473343da105e24b7e7f03e6123f04e15307d0f719f55a18c97d',
    'noor-visual/a3c0a0f624d7406413655083/workspace.js':
      '4ee7f29b7585cb9206029fd521afc244a65573cb5c4bef1b68ea6545bbdac24b',
    'connect/bundles/chunk-CLBTPHXY.js': 'a930f21e17ddb261b4b2620bbddb4804b134a9b458945e894fa5b44f7e551af5',
    'connect/bundles/chunk-K7VNH5JB.js': 'f5f9b3d79c2ae45d1489afcd0d0e83c4519199fd3e2dd0fb04532e1eeb398a96',
    'connect/bundles/chunk-NYZHJEZF.js': 'f795ded712bf641bea17d56b017ccf6d58f965655cffe56850cf8874430acb40',
    'connect/bundles/chunk-TZ7XS5IL.js': '6ad7e513986a1ef5587cf78f52beef224cd43e6c7751e28417155ab87fe32868',
    'connect/bundles/connect-FKJQYQZH.js': 'd3f29699eb6e39dccdf2de8e07a4a178639f252dd7f90f71923ec3f443eef28e',
    'connect/bundles/cover-DS4FPKXR.js': '89379a83cf59ac1f8a62e96dfff4dee7843c71b2a9b82bcd84b8fa6055e51c47',
  };
  for (const [file, digest] of Object.entries(expected)) {
    const bytes = readFileSync('dist-showcase/' + file);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), digest, file);
  }
});

test('the current visual worker starts from a single script with the versioned shell and original media', () => {
  const html = readFileSync('dist-showcase/index.html', 'utf8');
  const prefix = html.match(/(\/noor-visual\/[a-f0-9]{24}\/)workspace\.js/)[1];
  const manifest = JSON.parse(readFileSync('dist-showcase' + prefix + 'manifest.json', 'utf8'));
  const worker = readFileSync('dist-showcase/noor-visual-sw.js', 'utf8');
  assert.doesNotMatch(worker, /\bimport\s*[('"{]|cache-runtime\.js/);
  assert.equal(manifest.runtimeShell, true);
  assert.ok(worker.includes('NOOR_VISUAL_READY'));
  assert.ok(readFileSync('dist-showcase' + prefix + 'workspace.js', 'utf8').includes('NOOR_VISUAL_READY'));
  assert.deepEqual(manifest.core.map(item=>item.path.slice(prefix.length)).sort(),
    ['analogue.otf','chapter-fonts.css','workspace.css','workspace.js']);
  const style = readFileSync('dist-showcase' + prefix + 'workspace.css', 'utf8');
  assert.ok(html.includes(prefix + 'analogue.otf'));
  assert.match(style, /url\(["']?(?:\.\/)?analogue\.otf/);
  assert.doesNotMatch(style, /\/connect\/letter\/analogue\.otf/);
  assert.deepEqual(readFileSync('dist-showcase' + prefix + 'analogue.otf'),
    readFileSync('public/connect/letter/analogue.otf'));
  assert.ok(manifest.assets.length > 0);
  for (const {path, sha256} of [...manifest.core, ...manifest.assets]) {
    assert.ok(worker.includes(path) && worker.includes(sha256), path);
  }
  for (const name of ['overview-source-hq-20261028-first-v1.webp','personal-signature-source-v1.jpeg','analogue.otf']) {
    assert.ok(html.includes(name) && html.indexOf(name) < html.indexOf(prefix + 'workspace.css'), name);
  }
});

test('the published business client matches the shell digest and all order templates',async()=>{
  const { orderTemplates }=await import('../../public/js/order-templates.js');
  const { intakeFormat }=await import('../../public/js/order-policy.js');
  const client=readFileSync('dist-showcase/scripts/noor-upload.py');
  assert.deepEqual(client,readFileSync('scripts/noor-upload.py'));
  const digest=createHash('sha256').update(client).digest('hex');
  assert.ok(readFileSync('dist-showcase/index.html','utf8').includes(`name="noor-upload-sha256" content="${digest}"`));
  const catalog=JSON.parse(readFileSync('dist-showcase/scripts/noor-templates.json','utf8'));
  assert.equal(catalog.schema,1);
  assert.equal(catalog.templates.length,orderTemplates.length);
  for(const t of orderTemplates){
    const item=catalog.templates.find(row=>row.id===t.id);
    assert.deepEqual(item.direct,intakeFormat(t,'direct'));
    assert.deepEqual(item.qwj,intakeFormat(t,'qwj'));
  }
});

test('dynamic workspace omits the retired global black theme and sidebar offsets',()=>{
  const html=readFileSync('dist-showcase/index.html','utf8');
  assert.doesNotMatch(html,/<html[^>]+data-theme="black"/);
  const active=html.match(/noor-visual\/[a-f0-9]{24}\/workspace\.css/)[0];
  const css=readFileSync('dist-showcase/'+active,'utf8');
  assert.doesNotMatch(css,/#(?:10222a|416574|32d7dd|050a0c)\b|\.toast\{[^}]*left:calc\(50%\s*\+/i);
});
