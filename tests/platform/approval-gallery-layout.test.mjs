import test from 'node:test';
import assert from 'node:assert/strict';
import { legacyApprovalLetter, projectLetterHref } from '../../public/js/project-handoff.js';
import { renderNightBusiness } from '../../public/js/night-business.js';
import { emptyPersonalWorkspace } from '../../public/js/personal-workspace.js';

for (const [status, filter] of [
  ['pending', 'pending_review'],
  ['done', 'done'],
  ['all', 'all'],
])
  test('legacy approval links preserve the project, search and ' + status + ' scope in Connect', () => {
    const query = new URLSearchParams({ selected: 'review-1', project: 'p1', q: '校对 & 定稿?', status });
    const link = legacyApprovalLetter('#/approvals?' + query, 'business.ethansilas.com');
    const target = new URL(link, 'https://business.ethansilas.com');
    assert.equal(target.pathname, '/connect/');
    assert.deepEqual(Object.fromEntries(target.searchParams), {
      projectId: 'p1',
      approvalId: 'review-1',
      q: '校对 & 定稿?',
      filter,
    });
    assert.equal(legacyApprovalLetter('#/projects/p1'), null);
    assert.equal(legacyApprovalLetter('https://example.invalid/#/approvals'), null);
  });

test('a review opened from another project carries the original tabs and round for return', (t) => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'location');
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'location', before);
    else delete globalThis.location;
  });
  globalThis.location = { origin: 'https://business.ethansilas.com' };
  const link = projectLetterHref(
    '/connect/?projectId=p2&approvalId=r1',
    'p1',
    new URLSearchParams('round=2&tab=files')
  );
  const target = new URL(link, location.origin);
  assert.deepEqual(Object.fromEntries(target.searchParams), {
    projectId: 'p2',
    approvalId: 'r1',
    from: 'project',
    fromProject: 'p1',
    projectQuery: 'round=2&tab=files',
  });
});

test('review queue includes text handoffs by state without leaking them into a project filter', () => {
  const d = emptyPersonalWorkspace();
  d.textQueue = [
    { title: '待审 <新稿>', status: 'pending_review', href: '/connect/?jobId=a' },
    { title: '定稿', status: 'confirmed', href: '/connect/?jobId=b' },
  ];
  const render = (query) =>
    renderNightBusiness({
      page: 'approvals',
      d,
      q: new URLSearchParams(query),
      list: [],
      parts: { filters: '' },
    });
  assert.match(render(''), /待审 &lt;新稿&gt;/);
  assert.doesNotMatch(render(''), /jobId=b|<新稿>/);
  assert.match(render('status=done'), /jobId=b/);
  assert.doesNotMatch(render('project=p1'), /jobId=/);
  assert.doesNotMatch(render('q=缺失'), /jobId=/);
  d.textQueue = null;
  assert.match(render(''), /role="status"[^>]*>[\s\S]*data-action="retry"/);
});
