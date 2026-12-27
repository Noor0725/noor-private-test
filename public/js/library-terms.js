// Keep the same explicit vocabulary in the catalogue, the agent and private D1 imports.
// Only the curator's title/tags/subject get aliases. Never infer a topic from client body text.
const groups = {
  pitch:'创业路演 路演 融资路演 商业计划书 BP 创业计划书 创业融资 创业比赛 大学生创业 创业计划 创业大赛 投资人汇报 融资BP 创新创业 互联网+ 商赛 挑战杯 融资计划 投融资 资本路演 pitchdeck',
  proposal:'商业提案 方案汇报 方案比选 方案提案 提案 项目立项 业务方案 决策汇报 商务提案 竞标方案',
  defense:'答辩 论文答辩 答辩PPT 科研汇报 毕业答辩 开题答辩 研究汇报 毕设答辩 学术汇报 结题答辩 学生作业分析报告 课程作业汇报 小组展示',
  lesson:'公开课 课堂体验 课堂课件 课堂教学 公开课课件 授课课件 中小学公开课 试讲 小学课件 中学课件 教学课件 课堂互动',
  performance:'述职 述职报告 个人述职 年度工作汇报 工作汇报 工作总结 年终汇报 年度述职 年终总结 工作业绩 绩效述职',
  retrospective:'项目复盘 工作复盘 项目汇报 项目进展 复盘验收 过程与改进 项目验收 企业项目复盘 项目管理 项目工作汇报 结项验收 复盘报告 验收汇报 项目总结 结项报告 立项复盘 进度汇报 项目分析报告',
  product:'产品演示 产品介绍 产品发布 产品演示稿 产品展示 使用场景 功能演示 产品宣讲 Demo',
  portfolio:'作品集 个人作品集 创作过程 作品展示 作品汇报 项目作品集 案例展示 作品案例 Portfolio',
  'self-intro':'学生自我介绍 自我介绍 个人介绍 个人简历 个人展示 学生面试 校园竞聘 面试推免 个人竞赛 职场竞职 竞职人员自我介绍 面试竞聘 面试 竞聘 竞岗 竞职 竞选 岗位竞聘 求职简历 推免 保研 评优 评奖 个人比赛 校园比赛 职业生涯规划 生涯发展 职业规划 简历 CV Resume',
  'school-report':'校内汇报 学校汇报 向学校汇报 校园汇报 中小学报告 中小学汇报 学校工作汇报 校务汇报 学校报告 校长汇报 教研汇报 教研总结 学校述职 学生成果展示 阅读活动 读书分享 书香校园 教学成果 班级汇报',
  finance:'财务报告 公司财务报告 企业财务报告 年度经营复盘 年度财务报告 月度财务报告 财务分析报告 企业财务分析 公司分析报告 财务分析 财务汇报 财报 经营复盘 经营报告 经营分析 财务报表 财务复盘 年报 季报 月度经营分析 预算执行 预算差异 现金流 盈亏分析 多量级数据 财务经营报告',
  speech:'演讲稿 主题演讲稿 主题发言 演讲 主题演讲 发言稿 讲话稿 朗诵稿',
  report:'述职报告 年度总结 述职稿 述职文字稿 年度述职报告',
  paper:'论文 学术论文 学位论文 论文审阅 原稿审阅 论文修订',
  coursework:'课程作业 实践报告 课程设计 课程报告 学生作业 调研报告 实训报告 作业分析报告',
  drawing:'CAD 零件 工程图 装配图 尺寸图 机械制图 图框',
  course:'精品课 精品课件 说课 说课稿 说课课件 说课PPT 教学设计 教学方案 课标 学情 录课 微课 中小学说课',
  video:'视频制作 视频剪辑 剪辑与字幕 视频字幕 短视频 成片 口播视频',
};
export const foldTerm = value=>String(value??'').normalize('NFKC').toLowerCase().trim().replace(/\s+/gu,' ');
const compact=value=>foldTerm(value).replace(/[\s,，、·/‐–—_]+/gu,'');
const termsById=new Map(Object.entries(groups).map(([k,v])=>[
  'standard-'+k, [...new Set(v.split(' ').map(compact))],
]));
const aliases=new Set([...termsById.values()].flat());
export const templateAliases=id=>termsById.get(id)||[];
export const termList=value=>foldTerm(value).split(/[，,、·/|\s]+/u).filter(Boolean);

// Retain unknown words as mandatory filters. Joining is limited to known titles and aliases.
export function searchPhrase(text){
  const literal=foldTerm(text), joined=compact(text), words=termList(text);
  const compound=joined.replace(/(?:pptx?|幻灯片|演示文稿|模板|母版|课件)+$/u,'');
  const focus=aliases.has(joined)?joined:compound&&aliases.has(compound)?compound:'';
  if(focus===joined&&focus) return {literal,joined,words,focus,parts:[focus]};
  const parts=[];
  for(const word of words){
    if(aliases.has(word)||word.length<3){parts.push(word);continue;}
    // Match the longest declared phrase first. Preserve adjacent modifiers for AND matching.
    let at=0,plain='';
    while(at<word.length){
      let end=Math.min(at+18,word.length);
      while(end>at+1&&!aliases.has(word.slice(at,end)))end--;
      if(end<=at+1){plain+=word[at++];continue;}
      if(plain)parts.push(plain);
      parts.push(word.slice(at,end));at=end;plain='';
    }
    if(plain)parts.push(plain);
  }
  return {literal,joined,words,focus,parts:[...new Set(parts)]};
}

export function vocabulary(id,title,tags=[]){
  const explicit=templateAliases(id);
  const keys=[...new Set([...termList(title),...tags.flatMap(termList),...explicit])];
  if(!explicit.length){
    const compactTitle=compact(title),declared=new Set(keys);
    for(const terms of termsById.values()){
      if(terms.some(t=>declared.has(t)||(t.length>=4&&compactTitle.includes(t))))keys.push(...terms);
    }
  }
  return [...new Set(keys)];
}

export function matchesTopic(query,keywords){
  const direct=query.focus&&keywords.includes(query.focus);
  if(direct&&query.focus===query.joined)return true;
  return query.parts.length>0&&query.parts.every(w=>keywords.some(key=>key.includes(w)));
}

export function indexTerms(topic,title,tags){
  // Whole aliases and split tokens are delimited so short Latin words remain exact.
  const labels=['ppt','pptx','ppt模板','ppt母版','演示文稿','幻灯片','模板','母版'];
  return ' '+[...new Set([compact(title),...vocabulary(topic,title,tags),...tags.map(compact),...labels])].join(' ')+' ';
}
