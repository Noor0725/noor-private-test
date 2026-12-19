import { escapeHtml as e } from './markup.js';
import { channels } from './order-policy.js';
import { projectCategory } from './business-categories.js';

const scenes={
  auto:'按来信匹配',pending:'申请中',new:'新客 · 首次沟通',returning:'老客 · 首次沟通',confirm:'复述需求',
  schedule:'约首次看稿',sample:'样稿看稿',revise:'收到修改',full:'全稿看稿',final:'终稿确认',support:'售后',
};
const questions={
  PPT:'这份演示用在什么场合，主要给谁看？如果现场讲，有几分钟，含问答吗？请发来页数要求、指定模板和原稿，也请说明后续需要改哪些图表或文字。',
  CAD:'请发原图和关键尺寸，方便再确认一下单位、出图比例、软件版本和需要的文件格式吗？',
  演讲稿:'请问由谁发言、听众是谁、计划讲几分钟？有希望保留的事例或称谓，也可以一起发来。',
  论文:'请发带批注的 Word 原稿和格式要求，标出这次要审阅的章节和重点问题。',
  精品课:'请问是哪一学段、什么课题、几课时？请把教材、评审要求和需要提交的材料清单发来。',
  课程作业:'请发任务书、评分要求和现有材料，标出希望重点核对的部分及提交格式。',
  视频制作:'请问成片用在哪个平台，时长和画面比例有什么要求？请把素材、参考片和字幕要求一起发来。',
};
const rules=[
  [/投诉|退款|不满|差评|换人|换个设计|转单|纠纷|举报|维权|延期|超时|逾期|马上要|赶不上|违约|退单|赔付|太差|不行|重做|质量差|不合格|敷衍|不接受|不满意|催单|着急|来不及|重画|不对|垃圾|难看|没按|拖延/u,'交付官'],
  [/加我|加个?微|私聊|私下|转账|微信|付款码|红包|收款|支付宝|私单|电话联系|联系方式|手机号|电话号码|外链|密码|验证码|身份证|银行卡|扣款|代付|私付|qq|vx|v信|1[3-9]\d{9}/iu,'本人'],
  [/收费|价[格钱]|多少钱|多钱|预算|费用|便宜|议价|尾款|折扣|加钱|差价|优惠|额外|加急费|加页|加做|改价|\d元|块钱|付费|结算|补款|报价|单价|加价|下单|定金|订金|发票|￥|¥/u,'销售顾问'],
  [/原[件档稿图]|源[文档码稿]|可编辑|无水印|去.*水印|pptx|成品|发文件|交付|确认|同意|满意|定稿|通过|就这样|可以了|没问题|发货|售后|修改范围|保证|承诺|加急/iu,'本人'],
];
const select=(name,values,chosen)=>`<select name="${name}">${Object.entries(values).map(([key,text])=>
  `<option value="${key}"${chosen===key?' selected':''}>${e(text)}</option>`).join('')}</select>`;
function when(raw){
  const match=/^\d{4}-(\d\d)-(\d\d)T(\d\d:\d\d)$/.exec(raw||'');
  return match?Number(match[1])+'月'+Number(match[2])+'日 '+match[3]:'';
}

function matchScene(text){
  const revise=/调整|修订|修改|改一下|改成|替换|删掉|换成|挪到/u.test(text);
  const schedule=/什么时间|什么时候|几时|几点|多久|何时|哪天|看稿时间|出稿时间/u.test(text);
  return revise&&schedule?'':revise?'revise':schedule?'schedule':'';
}
function validBooking(raw,now){
  return !raw||Number.isFinite(Date.parse(raw+'+08:00'))&&Date.parse(raw+'+08:00')>now;
}

export function replyDraft({channel,scene,category,scope='',review='',message='',accepted=false,official=false,now=Date.now()}){
  const qwj=channel==='qwj';
  const manual=who=>({route:'人工处理 · '+(qwj?who:'本人'),text:''});
  const normalized=(message+' '+scope).normalize('NFKC').replace(/[\s\u200B-\u200D\uFEFF]+/gu,'');
  const risk=rules.find(([pattern])=>pattern.test(normalized));
  if(risk)return manual(risk[1]);
  if(scene==='pending'||qwj&&!accepted)return {route:'待接单成功',text:''};
  const auto=scene==='auto';
  if(auto){
    if(!message.trim())return {route:'待填写客户来信',text:''};
    scene=matchScene(message.normalize('NFKC').replace(/\s/gu,''));
    if(!scene)return manual('本人');
  }
  const hello=scene==='new'||scene==='returning';
  if(qwj&&hello&&!official)return {route:'待发送平台'+(scene==='new'?'新客':'老客')+'话术',text:''};
  if(['final','support'].includes(scene))return manual('本人');
  const stamp=when(review),topic=scope.trim().replace(/[。！]+$/u,'');
  const subject=questions[category]||'请问这次的用途、工作范围、文件格式和时间要求是什么？';
  const greeting=scene==='returning'?
    (qwj?'这次还沿用上次的风格吗？':'您好，很高兴再次合作！这次还沿用上次的风格吗？'):
    (qwj?'':'您好，我负责这次的制作。');
  const timing=stamp?'我计划在'+stamp+'发您看稿，这个时间方便吗？':'您希望什么时候看第一版，最晚什么时候需要定稿？';
  const missing=label=>({route:'待补充 · '+label,text:''});
  if(!validBooking(review,now))return {route:'待更新 · 看稿时间',text:''};
  if(scene==='confirm'&&!topic)return missing('需求摘要');
  if(['revise','schedule'].includes(scene)&&!stamp)return missing('下次看稿时间');
  const view=qwj?'水印预览':'预览';
  const texts={
    new:greeting+subject+timing,
    returning:greeting+(topic?'这次要做的是'+topic+'，对吗？':subject)+timing,
    confirm:'我再和您核对一下，这次要做的是'+topic+'。您看还有哪些需要补充？'+timing,
    schedule:timing,
    sample:'这是样稿的'+view+'，请您看看内容和风格是否合适。需要调整的地方可以按位置标出来，我一起核对。',
    revise:'收到，'+(topic?'这次我会调整'+topic+'。':'我会逐项核对您的修改意见。')+'下一版预计在'+stamp+'发您看。',
    full:'这是全稿的'+view+'，请您核对内容、细节和格式。有需要修改的地方，请标出具体位置。',
  };
  return Object.hasOwn(texts,scene)?{route:(auto?scenes[scene]+' · ':'')+'待本人复核',text:texts[scene]}:manual('本人');
}

export function replySheet(project,template,appointment=project?.order?.firstReview,preferredCategory){
  const channel=project?.order?.channel||'qwj',qwj=channel==='qwj';
  const category=template?.label||projectCategory(project?.category||preferredCategory||'PPT');
  const categories=Object.fromEntries(Object.keys(questions).map(key=>[key,key]));
  if(!categories[category])categories[category]=category;
  return `<form class="order-form" id="reply-sheet" data-ephemeral autocomplete="off">
    <div class="project-form-meta"><label>接单渠道${select('channel',channels,channel)}</label>
      <label>业务类型${select('category',categories,category)}</label></div>
    <label>沟通场景${select('scene',scenes,'new')}</label>
    <div class="order-platform"${qwj?'':' hidden'}>
     <label class="restore-check"><input type="checkbox" name="accepted">已收到接单成功通知或店员确认</label>
     <label class="restore-check" data-official><input type="checkbox" name="official">已发送侧边栏标准话术</label>
    </div>
    <label>客户来信<textarea name="message" rows="2" maxlength="1200"></textarea></label>
    <label data-topic hidden>需求摘要<input name="scope" maxlength="160"></label>
    <label data-time>约定看稿时间<input name="review" type="datetime-local" value="${e(appointment)}"></label>
    <output class="subtle" aria-live="polite"></output>
    <label data-reply hidden>回复草稿<textarea name="reply" rows="5" maxlength="1000"></textarea></label>
    <div class="button-row"><button type="button" class="outline-button" data-action="close-dialog">关闭</button>
      <button type="button" data-action="copy-reply" class="primary-button" disabled>复制草稿</button></div>
  </form>`;
}

export function refreshReply(form,changed){
  const fields=form.elements;
  const scene=fields.scene.value,channel=fields.channel.value;
  if(changed==='channel'||changed==='scene')fields.official.checked=false;
  if(changed==='channel')fields.accepted.checked=false;
  if(changed==='scene')fields.review.value=['revise','auto'].includes(scene)?'':fields.review.defaultValue;
  form.querySelector('.order-platform').hidden=channel!=='qwj'||scene==='pending';
  form.querySelector('[data-official]').hidden=!['new','returning'].includes(scene);
  const withScope=['confirm','returning','revise'].includes(scene);
  const withTime=['new','returning','confirm','schedule','revise','auto'].includes(scene);
  form.querySelector('[data-topic]').hidden=!withScope;
  form.querySelector('[data-time]').hidden=!withTime;
  const draft=replyDraft({channel,scene,category:fields.category.value,scope:withScope?fields.scope.value:'',
    review:withTime?fields.review.value:'',message:fields.message.value,accepted:fields.accepted.checked,official:fields.official.checked});
  if(changed!=='reply'||!draft.text)fields.reply.value=draft.text;
  form.querySelector('output').textContent=draft.route;
  form.querySelector('[data-reply]').hidden=!draft.text;
  form.querySelector('[data-action="copy-reply"]').disabled=!draft.text||!fields.reply.value.trim();
}
