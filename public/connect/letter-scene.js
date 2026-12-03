import {coverGestures} from './letter-gesture.js';
export function mountLetter(doc, {startFocused = false, waitForPaper = () => null, onFocus = () => {}, onOpen = () => {}} = {}) {
  const room = doc.querySelector('.letter-room');
  const paper = doc.getElementById('letter-paper');
  const photo = room.querySelector('.envelope-photo');
  const trigger = doc.getElementById('open-letter');
  const close = doc.getElementById('close-letter');
  const reducedMotion = doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)');
  const duration = 440;
  let opened = false, waiting = false;
  let tracks = [];
  paper.inert = true;

  function prepareCover() {
    if (!photo?.dataset.coverSrc) return;
    photo.src = photo.dataset.coverSrc;
    delete photo.dataset.coverSrc;
    photo.decode?.().catch(() => {});
  }

  function clearTracks() {
    for (const animation of tracks) {
      animation.onfinish = null;
      animation.cancel();
    }
    tracks = [];
  }

  function settle() {
    room.hidden = opened;
    paper.hidden = !opened;
    paper.inert = !opened;
    trigger.hidden = opened;
    if(close)close.hidden = !opened;
    doc.body.dataset.letter = opened ? 'open' : 'closed';
    clearTracks();
    if (opened) {
      doc.getElementById('workspace-title').focus({preventScroll:true});
      onFocus();
    } else {
      trigger.focus({preventScroll:true});
    }
  }

  function move(open) {
    if (opened === open) return;
    opened = open;
    if(open)onOpen();
    else prepareCover();
    trigger.setAttribute('aria-expanded', String(open));
    if (reducedMotion.matches || !paper.animate) { settle(); return; }

    // Both surfaces are viewport-sized. Only compositor transforms and opacity
    // change during the handoff; the letter keeps its final typesetting.
    room.hidden = false;
    paper.hidden = false;
    paper.inert = true;
    trigger.hidden = open;
    if(close)close.hidden = !open;
    doc.body.dataset.letter = open ? 'opening' : 'closing';
    if (!tracks.length) {
      const timing = {duration, easing:'cubic-bezier(0.22, 1, 0.36, 1)', fill:'both'};
      const photo = room.animate([
        {transform:'scale(1)', opacity:1},
        {transform:'scale(1.035)', opacity:0}
      ], timing);
      const page = paper.animate([
        {transform:'translateY(24px)', opacity:0},
        {transform:'translateY(0)', opacity:1}
      ], timing);
      tracks = [photo,page];
      for (const track of tracks) track.currentTime = open ? 0 : duration;
      page.onfinish = () => {
        if (page.playState === 'finished') settle();
      };
    }
    for (const track of tracks) {
      track.updatePlaybackRate(open ? 1 : -1);
      track.play();
    }
  }

  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches && tracks.length) settle();
  });
  coverGestures(trigger);
  trigger.addEventListener('click', async () => {
    if(waiting)return;
    const pending=waitForPaper();
    if(pending){
      waiting=true;trigger.setAttribute('aria-busy','true');
      await pending;
      waiting=false;trigger.removeAttribute('aria-busy');
    }
    move(true);
  });
  close?.addEventListener('click', () => move(false));
  doc.addEventListener('keydown', event => {
    if (close && event.key === 'Escape' && !event.defaultPrevented && opened && !doc.querySelector('dialog[open]')) {
      event.preventDefault();
      move(false);
    }
  });
  if (startFocused) {
    opened = true;onOpen();
    trigger.setAttribute('aria-expanded', 'true');
    settle();
    if (photo?.dataset.coverSrc) {
      close?.addEventListener('pointerenter', prepareCover, {once:true});
      close?.addEventListener('focus', prepareCover, {once:true});
      doc.defaultView.requestAnimationFrame(() => doc.defaultView.requestAnimationFrame(prepareCover));
    }
  }
  const earlyPress=trigger.hasAttribute('data-open-requested');
  trigger.dataset.openHandler='';
  trigger.removeAttribute('data-open-requested');
  if(earlyPress&&!startFocused)queueMicrotask(()=>{
    trigger.removeAttribute('aria-busy');
    trigger.click();
  });
  return {open:() => move(true), close:() => move(false)};
}
