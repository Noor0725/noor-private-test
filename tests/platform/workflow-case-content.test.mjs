import test from 'node:test';
import assert from 'node:assert/strict';
import {artifactPreview} from '../../public/js/workflow-views.js';
import {renderWorkflowCase} from '../../public/js/workflow-case-content.js';
import {projectRoundMarkup} from '../../public/js/project-round-view.js';
import {emptyPersonalWorkspace,createPersonalProject,registerTextArtifact,submitVersion} from '../../public/js/personal-workspace.js';
import {createSource,linkMaterial,recordHandoff} from '../../public/js/workspace-model.js';
import {decide} from '../../public/js/workflow-model.js';

test('the round inspector keeps legacy handoff notes and exact input and output versions',()=>{
 const data=emptyPersonalWorkspace(),projectId='case-project',now='2026-11-29T01:00:00.000Z';
 createPersonalProject(data,{name:'技术验收',category:'软件开发'},now,projectId);
 const input=createSource(data,{name:'输入',content:'范围',source:'项目记录'},'case-input');
 linkMaterial(data,{projectId,materialId:input.id,versionId:input.currentVersionId},now,'case-ref');
 const output=registerTextArtifact(data,{projectId,name:'输出',content:'结果',summary:'初版'},now,'case-output');
 for(const [i,kind] of ['内容审核','初稿定版'].entries()){
  const review=submitVersion(data,{fileId:output.id,versionId:output.currentVersionId,kind,question:'核对版本'},now,'review-'+i);
  decide(data,review.id,'confirmed','符合要求',now,'decision-'+i);
 }
 recordHandoff(data,projectId,'CODEX','技术归档',now,'case-receipt');
 const before=JSON.stringify(data),html=renderWorkflowCase(data,projectId);
 assert.match(html,/workflow-case-title/);
 assert.match(html,/data-phase="delivered"/);
 assert.match(html,/技术归档/);
 assert.ok(html.includes(`data-download="${output.id}" data-version="${output.currentVersionId}"`));
 assert.ok(html.includes(`selected=${input.id}&version=${input.currentVersionId}`));
 assert.doesNotMatch(html,/六阶段时间线|data-case-node/);
 assert.equal(renderWorkflowCase(data,'missing'),'');
 assert.equal(JSON.stringify(data),before);
});

test('a project without rounds opens Markdown only from its version-bound file card',()=>{
 const data=emptyPersonalWorkspace(),projectId='case-archive',now='2026-12-02T01:00:00.000Z';
 createPersonalProject(data,{name:'归档',category:'软件开发'},now,projectId);
 const text='# 验收\n\n[NOOR Business](https://business.ethansilas.com/) 与 `code`\n\n- 第一项\n\n| 视口 | 数量 |\n|---|---:|\n| 移动 | 8 |\n\n'+'正文'.repeat(650)+'完毕';
 registerTextArtifact(data,{projectId,name:'summary.txt',content:'归档',summary:'摘要'},now,'case-txt');
 registerTextArtifact(data,{projectId,name:'report.md',content:text,summary:'验收'},now,'case-md');
 const html=renderWorkflowCase(data,projectId),panel=html.split('<h4>项目产物</h4>')[1].split('</section>')[0];
 assert.match(panel,/data-action="artifact-preview" data-file="case-md" data-version="case-md-v1"/);
 assert.doesNotMatch(panel,/<table>|完毕/);
 const preview=artifactPreview(data,'case-md','case-md-v1','output',{links:true}).html;
 assert.match(preview,/<a href="https:\/\/business\.ethansilas\.com\/"/);
 assert.match(preview,/<code>code<\/code>/);assert.match(preview,/<li>第一项<\/li>/);
 assert.match(preview,/<td class="cell-right">8<\/td>/);assert.match(preview,/完毕/);
 assert.equal((panel.match(/class="round-file"/g)||[]).length,2);
 assert.equal((panel.match(/data-download=/g)||[]).length,2);
 assert.doesNotMatch(panel,/<small>/);
 assert.doesNotMatch(panel,/\|---|# 验收|\[NOOR Business\]/);
 const project=projectRoundMarkup(data,data.projects[0]);
 assert.match(project,/data-detail-return/);
 assert.match(project,/关键时间线与活动记录/);
 assert.match(project,/class="round-disclosures"/);
 assert.doesNotMatch(project,/<table>|完毕|关联的智能体任务登记/);
 assert.match(project,/from=project/);
 assert.doesNotMatch(project,/workflow-case-title|from=workflow/);
 assert.doesNotMatch(html,/关键时间线与活动记录/);
});
