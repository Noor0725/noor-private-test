export const businessCategories = Object.freeze([
  ['slides', 'PPT'],
  ['paper', '论文'],
  ['coursework', '课程作业'],
  ['cad', 'CAD'],
  ['video', '视频制作'],
  ['course', '精品课'],
  ['speech', '演讲稿'],
]);
export const CATEGORIES = Object.freeze(businessCategories.map(([, label]) => label));
export const INTERNAL_CATEGORY = '内部/测试';
const legacyCategories = new Set(['文案', '个人项目', '软件开发', 'CAD 设计与装配工程']);
// Older synchronization clients still create internal projects with these values.
export const isSupportedProjectCategory = value => CATEGORIES.includes(value) || value==='paper' || legacyCategories.has(value);

const aliases = new Map([
  ['ppt', 'PPT'], ['ppt 与演示', 'PPT'], ['演示文稿', 'PPT'],
  ['paper', '论文'], ['论文写作', '论文'], ['学术论文', '论文'],
  ['高校课程作业', '课程作业'],
  ['cad', 'CAD'], ['cad 工程图', 'CAD'], ['cad 设计与装配工程', 'CAD'],
  ['视频剪辑', '视频制作'],
]);

export function projectCategory(value) {
  const category = typeof value === 'string' ? value.trim() : '';
  return CATEGORIES.includes(category) ? category : (aliases.get(category.toLowerCase()) || INTERNAL_CATEGORY);
}

export function projectCategoryOptions(current) {
  const label = projectCategory(current);
  const standard = CATEGORIES.map(category => [current && label === category ? current : category, category]);
  return current && label === INTERNAL_CATEGORY ? [[current, label], ...standard] : standard;
}
