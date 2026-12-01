var TrialDisplay = (function(){
  function create(toggle, prompt, onRotate){
    const root = document.documentElement;
    const phone = matchMedia('(hover: none) and (pointer: coarse) and (max-width: 600px), (hover: none) and (pointer: coarse) and (max-height: 600px)');
    const portrait = matchMedia('(orientation: portrait)');
    const content = document.querySelectorAll('.mast, main');
    const rotateToggle = prompt.querySelector('button');
    const request = root.requestFullscreen || root.webkitRequestFullscreen;
    const native = () => document.fullscreenElement || document.webkitFullscreenElement;
    let blocked = false, tried = false, waiting = false, locked = false, theater = false, focus;
    function layout(){
      root.classList.toggle('trial-phone',phone.matches);
      const next = phone.matches && portrait.matches;
      if (next === blocked) return;
      blocked = next;
      if (blocked) focus = document.activeElement;
      prompt.hidden = !blocked;
      content.forEach(el=>{el.inert = blocked;});
      if (blocked) prompt.focus({preventScroll:true});
      else focus?.focus({preventScroll:true});
      onRotate();
    }
    function fullscreenChanged(){
      const full = !!native();
      toggle.setAttribute('aria-pressed',full || theater);
      rotateToggle.setAttribute('aria-pressed',full || theater);
      if (full && phone.matches && !locked){
        locked = true;
        try { Promise.resolve(screen.orientation?.lock?.('landscape')).catch(()=>{}); } catch (_) {}
      } else if (!full && locked){
        locked = false;
        try { screen.orientation?.unlock?.(); } catch (_) {}
      }
    }
    function immersive(value){
      theater = value;
      root.classList.toggle('trial-theater',value);
      fullscreenChanged();
    }
    async function enter(activated){
      if (native() || theater || waiting) return;
      if (!request){
        if (activated) immersive(true);
        return;
      }
      waiting = true;
      try {
        await request.call(root);
      } catch (_) {
        if (activated) immersive(true);
      } finally {waiting = false;}
    }
    function activate(){
      if (tried) return;
      tried = true;
      enter(true);
    }
    async function switchFullscreen(){
      tried = true;
      if (native()){
        try { await (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (_) {}
      } else if (theater) immersive(false);
      else enter(true);
    }
    toggle.onclick = rotateToggle.onclick = switchFullscreen;
    for (const media of [phone,portrait]){
      if (media.addEventListener) media.addEventListener('change',layout);
      else media.addListener(layout);
    }
    document.addEventListener('fullscreenchange',fullscreenChanged);
    document.addEventListener('webkitfullscreenchange',fullscreenChanged);
    window.addEventListener('load',()=>{if (!tried) enter(false);},{once:true});
    layout();
    return {activate,blocked:()=>blocked};
  }
  return {create};
})();
