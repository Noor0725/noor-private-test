import { businessCategories } from './business-categories.js';

// Built-ins are immutable reading copies. A project stores the agreed text, so a
// later change to this catalogue never rewrites an existing commission.
const catalog = [
  ['pitch', 'slides', '融资 BP · 路演', '融资阶段与听众、产品和付费方、真实经营数据与期间、融资用途、现场或阅读、净讲时长与计页范围、画幅和品牌规范、目标软件与可编辑范围',
    '先说清谁遇到什么问题、怎样使用产品、谁付钱。早期突出团队与验证，已有经营数据时核对增长、回款与复购。先试排产品路径和核心指标，确认后再做全稿。',
    '按约定时长和页数编排。若约定 14 页，可用定位、用户困境、现有做法、产品、使用路径、验证、时机、市场、收入模式、竞争差异、团队、进展、里程碑、融资用途。逐页列结论、证据位置、图形和秒数。',
    '交付可编辑 PPTX 和同版预览。分清实际值、目标与估算，核对期间、分母和单位。试改标题与图表数据并重开。现场稿完整放映计时，阅读稿独立核对前提与结论。'],
  ['proposal', 'slides', '商业提案 · 方案汇报', '决策人与场合、待决事项、现状和备选方案、预算口径和数据、净讲时长与页数、品牌与画幅、目标软件和可编辑范围',
    '开场提出待决问题。用同一口径比较现状与候选方案，说明推荐理由、前提与会改变选择的条件。先交一张比选表和一张执行计划。',
    '给每页列出结论、原始依据和讲述时间。预算分开列一次性与持续费用，实施页列出负责人、日期和验收条件。结尾明确请谁决定什么。',
    '交付可编辑 PPTX 和同版预览。复算各方案和前提变化后的结果，重开试改文字及底表。逐页检查品牌、可读性和链接，按约定实测放映与时间。'],
  ['defense', 'slides', '答辩 PPT · 研究汇报', '论文确认版、听众和匿名要求、时长与问答、学校模板与计页范围、必讲图表和原表位置、讲稿和动画、放映软件及编辑范围',
    '围绕研究问题组织背景、方法、发现和局限，按学校必讲栏目取舍。先试排方法页和关键结果页，核对长题名、证据和字号。',
    '逐页标出结论、原文章节或图表号、组别、单位与分母。图中保留关键比较，备注写口播和秒数。按追问准备备查页。',
    '交付可编辑 PPTX 和同版预览。复核原文、引用、匿名与页码。重开试改标题和约定图表，完整计时放映，单测动画、讲稿和备查跳转。'],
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
