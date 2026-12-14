import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyPersonalWorkspace, submitVersion } from '../../public/js/personal-workspace.js';
import { submitForm } from '../../public/js/personal-forms.js';
import { inputSignature } from '../../public/js/input-context.js';
import { runForProject } from '../../public/js/workspace-model.js';

const now = '2026-09-08T08:00:00Z';
function fixture(category) {
  const data = emptyPersonalWorkspace();
  data.projects.push({ id: 'p', category, lifecycle: 'active' });
  data.files.push({
    id: 'f',
    projectId: 'p',
    name: '测试稿',
    currentVersionId: 'v',
    versions: [{ id: 'v', label: '第一版' }],
  });
  return data;
}

test('workflow and stored review signatures resolve the same category template, including legacy values', () => {
  for (const [category, template] of Object.entries({
    精品课: 'lesson',
    PPT: 'presentation',
    论文: 'document',
    文案: 'document',
    paper: 'personal',
    课程作业: 'personal',
    CAD: 'personal',
    演讲稿: 'personal',
    视频制作: 'personal',
    软件开发: 'personal',
    个人项目: 'personal',
  })) {
    const data = fixture(category);
    assert.equal(runForProject(data, 'p').template.id, template);
    assert.equal(inputSignature(data, 'p'), JSON.stringify({ template, inputs: [] }));
    data.workspace.plans.push({ projectId: 'p', templateId: 'presentation' });
    assert.equal(runForProject(data, 'p').template.id, 'presentation');
    assert.equal(inputSignature(data, 'p'), JSON.stringify({ template: 'presentation', inputs: [] }));
  }
});
test('submission options mirror command eligibility as the selected inputs change', () => {
  const data = fixture('论文');
  const send = (kind, id) =>
    submitVersion(data, { fileId: 'f', versionId: 'v', kind, question: '核对版本' }, now, id);
  const options = () =>
    [...submitForm(data, 'f', 'v').matchAll(/<option>([^<]+)<\/option>/g)].map((match) => match[1]);
  assert.deepEqual(options(), ['内容审核', '初稿定版']);
  send('内容审核', 'a');
  assert.deepEqual(options(), ['初稿定版']);
  assert.throws(() => send('内容审核', 'b'), /已提交/);
  assert.throws(() => send('未知', 'b'), /审批类型/);
  send('初稿定版', 'b');
  assert.deepEqual(options(), []);
  assert.equal(runForProject(data, 'p').steps[2].reviews.length, 1);
  data.workspace.plans.push({ projectId: 'p', templateId: 'lesson' });
  assert.deepEqual(options(), ['内容审核', '初稿定版']);
  assert.equal(runForProject(data, 'p').steps[2].reviews.length, 0);
  send('内容审核', 'c');
  assert.deepEqual(options(), ['初稿定版']);
});
