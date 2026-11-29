export function mountLetter(doc, {startFocused = false, onFocus = () => {}} = {}) {
  const room = doc.querySelector('.letter-room');
  const paper = doc.getElementById('letter-paper');
  const trigger = doc.getElementById('open-letter');
  const close = doc.getElementById('close-letter');
  const reducedMotion = doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)');
  const openDuration = 1100;
  const closeDuration = 900;
  let opened = false;
  let tracks = [];
  paper.inert = true;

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
    close.hidden = !opened;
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
    trigger.setAttribute('aria-expanded', String(open));
    if (reducedMotion.matches || !paper.animate) { settle(); return; }

    // Both surfaces are viewport-sized. Only compositor transforms and opacity
    // change during the handoff; the letter keeps its final typesetting.
    room.hidden = false;
    paper.hidden = false;
    paper.inert = true;
    trigger.hidden = open;
    close.hidden = !open;
    doc.body.dataset.letter = open ? 'opening' : 'closing';
    if (!tracks.length) {
      const timing = {duration:openDuration, easing:'linear', fill:'both'};
      const photo = room.animate([
        {transform:'scale(1)', opacity:1, easing:'cubic-bezier(.35,0,.25,1)'},
        {transform:'scale(1.055)', opacity:.78, offset:.46, easing:'ease-out'},
        {transform:'scale(1.08)', opacity:0, offset:.81},
        {transform:'scale(1.08)', opacity:0}
      ], timing);
      const page = paper.animate([
        {transform:'translateY(26px)', opacity:0, offset:0},
        {transform:'translateY(26px)', opacity:0, offset:.17, easing:'cubic-bezier(.32,0,.21,1)'},
        {transform:'translateY(4px)', opacity:.98, offset:.72, easing:'cubic-bezier(.21,.65,.3,1)'},
        {transform:'none', opacity:1}
      ], timing);
      tracks = [photo,page];
      for (const track of tracks) track.currentTime = open ? 0 : openDuration;
      page.onfinish = () => {
        if (page.playState === 'finished') settle();
      };
    }
    for (const track of tracks) {
      track.updatePlaybackRate(open ? 1 : -openDuration / closeDuration);
      track.play();
    }
  }

  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches && tracks.length) settle();
  });
  trigger.addEventListener('click', () => move(true));
  close.addEventListener('click', () => move(false));
  doc.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.defaultPrevented && opened) {
      event.preventDefault();
      move(false);
    }
  });
  if (startFocused) {
    if (reducedMotion.matches) move(true);
    else doc.defaultView.requestAnimationFrame(() => doc.defaultView.requestAnimationFrame(() => move(true)));
  }
  return {open:() => move(true), close:() => move(false)};
}
