// The photograph stays in place. The upper fold turns away from its crease,
// the sheet squares to the reader and the ink settles onto the open paper.
export function mountLetter(doc, {startFocused = false, onFocus = () => {}} = {}) {
  const find = query => doc.querySelector(query);
  const frame = find('.envelope-frame');
  const trigger = find('#open-letter');
  const close = find('#close-letter');
  const paper = find('#letter-paper');
  const camera = find('.letter-camera');
  const fold = find('.envelope-fold');
  const sheet = find('.letter-sheet');
  const ink = find('.letter-ink');
  const motion = doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)');
  const duration = 1100;
  let goal = false;
  let tracks = [];

  function track(node, frames) {
    const animation = node.animate(frames, {duration, fill:'both', easing:'linear'});
    animation.pause();
    animation.currentTime = 0;
    return animation;
  }

  function alignFold() {
    const {width, height} = frame.getBoundingClientRect();
    const scale = Math.max(width / 1086, height / 724);
    const position = doc.defaultView.matchMedia('(max-aspect-ratio: 9/10)').matches ? .55 : .5;
    const left = (width - 1086 * scale) * position;
    const top = (height - 724 * scale) / 2;
    const point = ([x,y]) => (left + x * scale) + 'px ' + (top + y * scale) + 'px';
    const vertices = [[277,71],[1057,192],[1010,388],[655,459],[212,299]];
    fold.style.clipPath = 'polygon(' + vertices.map(point).join(',') + ')';
    fold.style.transformOrigin = point([626,379]);
  }

  function prepare() {
    tracks = [
      track(camera, [
        {transform:'scale(1)', filter:'blur(0px)', offset:0, easing:'cubic-bezier(.4,0,.2,1)'},
        {transform:'scale(1.40)', filter:'blur(1px)', offset:.74, easing:'ease-out'},
        {transform:'scale(1.48)', filter:'blur(5px)', offset:1}
      ]),
      track(fold, [
        {transform:'perspective(1100px) rotateX(0deg)', opacity:0, offset:0},
        {transform:'perspective(1100px) rotateX(0deg)', opacity:1, offset:.075, easing:'cubic-bezier(.5,0,.5,1)'},
        {transform:'perspective(1100px) rotateX(-75deg)', opacity:1, offset:.49, easing:'ease-out'},
        {transform:'perspective(1100px) rotateX(-104deg)', opacity:0, offset:.67},
        {transform:'perspective(1100px) rotateX(-104deg)', opacity:0, offset:1}
      ]),
      track(sheet, [
        {transform:'perspective(1200px) translateY(16vh) rotateZ(10deg) rotateX(38deg) scale(.64)', opacity:0, offset:0},
        {transform:'perspective(1200px) translateY(16vh) rotateZ(10deg) rotateX(38deg) scale(.64)', opacity:0, offset:.18, easing:'cubic-bezier(.4,0,.42,1)'},
        {transform:'perspective(1200px) translateY(2vh) rotateZ(4deg) rotateX(13deg) scale(.91)', opacity:1, offset:.59, easing:'cubic-bezier(.16,.85,.3,1)'},
        {transform:'none', opacity:1, offset:1}
      ]),
      track(ink, [
        {opacity:0, transform:'translateY(7px)', offset:0},
        {opacity:0, transform:'translateY(7px)', offset:.56, easing:'ease-out'},
        {opacity:1, transform:'none', offset:1}
      ])
    ];
    tracks[0].onfinish = () => settle(goal);
  }

  function settle(open) {
    doc.body.dataset.letter = open ? 'open' : 'closed';
    trigger.hidden = open;
    close.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
    paper.hidden = !open;
    paper.inert = !open;
    if (open) {
      find('#workspace-title').focus({preventScroll:true});
      onFocus();
    } else {
      trigger.focus({preventScroll:true});
    }
  }

  function move(open) {
    if (goal === open) return;
    goal = open;
    trigger.setAttribute('aria-expanded', String(open));
    doc.body.dataset.letter = open ? 'opening' : 'closing';
    trigger.hidden = true;
    close.hidden = !open;
    paper.hidden = false;
    paper.inert = true;
    if (motion.matches || !sheet.animate) {
      for (const animation of tracks) { animation.pause(); animation.currentTime = open ? duration : 0; }
      settle(open);
      return;
    }
    alignFold();
    if (!tracks.length) prepare();
    // All tracks use the same normalized timeline so a mid-flight reversal
    // picks up the fold exactly where it was when Escape was pressed.
    for (const animation of tracks) {
      animation.playbackRate = open ? 1 : -duration / 900;
      animation.play();
    }
  }

  trigger.addEventListener('click', () => move(true));
  close.addEventListener('click', () => move(false));
  doc.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.defaultPrevented && goal) {
      event.preventDefault();
      move(false);
    }
  });
  if (startFocused) {
    if (motion.matches) move(true);
    else doc.defaultView.requestAnimationFrame(() => doc.defaultView.requestAnimationFrame(() => move(true)));
  }
  return {open:() => move(true), close:() => move(false)};
}
