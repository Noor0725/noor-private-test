// Preserve static theme sheets verbatim. Dynamic pages receive shared rules only.
import fs from 'node:fs';
import postcss from 'postcss';
const shared=[];
for(const name of ['style-variants','page-themes']){
 const css=postcss.parse(fs.readFileSync(`public/css/${name}.css`,'utf8'));
 css.walkRules(rule=>{
  const isStatic=rule.selectors.map(selector=>/\[data-style(?:[=\]~|^$*])/.test(selector));
  if(isStatic.some(Boolean)&&!isStatic.every(Boolean))throw Error(`Mixed static/shared selector requires manual review: ${rule.selector}`);
  if(isStatic.every(Boolean))rule.remove();
 });
 css.walkAtRules(rule=>{if(rule.nodes&&!rule.nodes.some(node=>node.type!=='comment'))rule.remove();});
 shared.push(css.toString());
}
fs.writeFileSync('public/css/theme-dynamic-shared.css',shared.join('\n'));
