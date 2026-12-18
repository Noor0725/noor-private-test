import { businessCategories } from './business-categories.js';

// Built-ins are immutable reading copies. A project stores the agreed text, so a
// later change to this catalogue never rewrites an existing commission.
const catalog = [
  ['pitch', 'slides', '融资 BP · 路演', '融资阶段与行业、投资人、一句话定位、用户证据、商业模式、目标页数与画幅、品牌资料',
    '先用四句话讲清愿景、客户遇到的阻力、产品怎样解决和谁付费。种子期聚焦团队与验证，成长期用真实增长与复购支撑判断。只展开一到两个核心优势。',
    '画幅默认 16∶9，按约定页数排版。14 页版本依次为定位、核心价值、产品优势、体验路径、收入模式、市场洞察、用户痛点、机会、方案、团队、进展、增长、路线图、融资用途。每页列出结论、证据、图形和素材出处。',
    '交付可编辑 PPTX 和预览件。产品用原型，技术用输入到输出的流程，经营数据用带单位和时间范围的图表。逐页核对版式与证据，实际播放检查动画。'],
  ['proposal', 'slides', '商业提案 · 方案汇报', '决策人、汇报场合、希望促成的决定、时长或页数、品牌规范、现有方案及数据',
    '开场说明要做的决定。用现状和目标界定差距，比较可选路径，再说明推荐方案的成本、收益和资源需求。',
    '以一张方案总图串起场景、实施步骤和里程碑，明确每个环节的负责人和验收条件。关键数字标注依据。',
    '交付可编辑 PPTX 和预览件。逐页核对数据、口径和品牌规范，图表与文字可修改，检查投影可读性。'],
  ['defense', 'slides', '答辩 PPT · 研究汇报', '原稿版本、汇报对象、答辩时长、学校模板、必讲图表、讲稿与动画需求',
    '围绕研究问题组织材料，按背景、方法、发现与结论展开。每个主要结论对应原稿中的一项证据。',
    '按时长分配页数，标记原稿图号、变量和单位。结果页标题写发现，图中突出关键比较，讲稿承接上下页。',
    '交付可编辑 PPTX 和预览件。核对原文、图表、引用和讲述时长。单独测试动画与跨页衔接。'],
  ['speech', 'speech', '演讲稿 · 主题发言', '发言人身份、听众、场合、时长、主题、真实事例、语气与称谓',
    '从发言人与听众共有的经历切入。围绕一个明确观点选择具体事例，保留人物、时间和结果之间的联系。',
    '用适合朗读的短句连接各节，结尾落到听众能采取的行动。根据实读时长调整段落比例。',
    '交付可编辑讲稿。核对称谓、事实、人名与数字，通读计时，按约定格式排版。'],
  ['report', 'speech', '述职报告 · 年度总结', '岗位、汇报对象、起止日期、职责范围、工作台账、考核指标、篇幅与格式',
    '按岗位责任归纳工作。每项写清目标、具体行动和可核实的结果，用一件代表性工作讲明本人贡献。',
    '区分个人与团队成果。未达目标的部分写清影响和下一步安排，给出负责人、时间与衡量方式。',
    '提交可编辑正文。关键数据逐项对照台账，统一统计周期和计量单位，核对总字数与分节篇幅。'],
  ['paper', 'paper', '论文 · 原稿审阅与修订', '原始 Word、修改意见、章节范围、图表与公式、引文来源、格式规范、交付版本',
    '通读对应章节、批注、表格、公式与图注。把每条意见定位到原稿位置，先核实数据和方法，再调整论证与措辞。',
    '按研究问题、所用证据与结论组织段落。术语对应实际变量和场景，保留原有编号、引文和结果的适用范围。',
    '按约定交付可编辑修订稿。对照原稿回读改动，检查公式、图表、引文和交叉引用，逐页复核排版。'],
  ['coursework', 'coursework', '课程作业 · 实践报告', '任务书、评分项、已有作业、实验数据、课程模板、文件格式和提交清单',
    '把评分项对应到作业章节与附件。根据已有过程记录整理方法、关键步骤、观察结果和解释。',
    '逐项核验计算、图表与结论，区分实验记录和示例。涉及代码时按原环境做一次复现。',
    '按任务书核对文件、命名与格式。表格保留计算依据，代码与报告使用相同数据版本。'],
  ['drawing', 'cad', 'CAD · 零件与工程图', '原图或草图、关键尺寸、单位、公差、配合关系、视图、图框、软件版本及输出格式',
    '先列尺寸基准和约束，核对孔位、轴线、截面与装配关系。缺失的关键尺寸单独确认。',
    '按约定格式建模或出图。先复核关键尺寸和几何关系，再完成视图、标注、图层、比例与图框。',
    '交付约定的源文件及尺寸预览。回读交换文件并复测关键尺寸，检查图层、比例、标注与打印范围。'],
  ['course', 'course', '精品课 · 教学设计', '学段与课题、课标、学情、课时、教材、评审细则、课件与录制规格',
    '把学习目标落实到可观察的课堂行为。围绕一个重点设计导入、示范、练习、反馈和迁移活动。',
    '按时间轴配对教师口播、学生活动、课件页面与板书，给每个目标设置一道可检查的任务。',
    '按清单提交教案、课件与配套素材。核对时间分配、页码、教学目标与评价任务，试播音视频。'],
  ['video', 'video', '视频制作 · 剪辑与字幕', '用途、时长、比例、素材清单、参考片、片头片尾、字幕、音乐授权与导出规格',
    '按镜头顺序写时间码、画面、旁白与声音。先剪一个包含关键节奏和字幕样式的片段。',
    '按确认的节奏完成剪辑，统一对白响度、字幕安全区和色彩，保留素材与工程之间的相对路径。',
    '按约定交付成片和工程。检查首尾帧、音画同步、字幕错字、黑帧和导出参数，完整播放验收。'],
];

export const orderTemplates = Object.freeze(catalog.map(([id, category, name, intake, direction, outline, acceptance]) => {
  const label = businessCategories.find(([key]) => key === category)[1];
  const fields=intake.split('、').map(title=>'- '+title+'　______').join('\n');
  const content = ['# ' + name, '## 需求确认', fields, '## 制作要求', direction, outline, '## 验收', acceptance].join('\n\n');
  return Object.freeze({id: 'standard-' + id, category, label, name, intake, direction, outline, acceptance, content});
}));
export const orderTemplate = id => orderTemplates.find(item => item.id === id);
export function standardEntries(data) {
  const existing = new Set(data.workspace.materials.map(m => m.id));
  return orderTemplates.filter(t => !existing.has(t.id)).map(t => {
    const version = {id:t.id+'-v1', label:'v1.0', content:t.content, summary:t.intake};
    const material = {id:t.id, name:t.name, type:'text', source:'NOOR', currentVersionId:version.id, versions:[version], standard:true};
    const projects = new Set(data.projects.filter(p => p.order?.templateId === t.id).map(p => p.id));
    return {material, version, projects, title:t.name, categories:[t.category], shelf:'templates', format:t.label, meta:'内置', claimed:projects.size>0};
  });
}
