(() => {
  const key = 'rs.christmas.welcome.2026.closedAt';
  const cooldown = 3 * 60 * 60 * 1000;
  const dialog = document.getElementById('christmasWelcome');
  if (!dialog || !isChristmas2026Season()) return;

  function lastClose() {
    for (const name of ['localStorage','sessionStorage']) {
      try {
        const time = Number(window[name].getItem(key));
        if (time > 0) return time;
      } catch { /* Storage may be blocked. */ }
    }
    return 0;
  }
  function rememberClose() {
    const closedAt = String(Date.now());
    for (const name of ['localStorage','sessionStorage']) {
      try {
        window[name].setItem(key,closedAt);
        return;
      } catch { /* Try tab storage when persistent writes are blocked. */ }
    }
  }
  function show() {
    if (!isChristmas2026Season() || document.hidden || dialog.open) return;
    if (Date.now() - lastClose() < cooldown) return;
    if (document.querySelector('dialog[open]')) {
      document.addEventListener('close', schedule, {capture:true,once:true});
      return;
    }
    const canvas = dialog.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const heading = dialog.querySelector('header');
    const timer = heading.querySelector('p');
    const numbers = timer.querySelectorAll('b');
    const state = {rotation:0,timeSec:0,starRotation:0,projected:[],hitBoxes:[]};
    let lastFrame=0, frame, interval;
    function tick(){
      if (!isChristmas2026Season()) {dialog.close();return;}
      const left=Math.ceil((CHRISTMAS_DECORATIONS_END_MS-Date.now())/1000);
      if (left<=0) {
        if (!timer.hidden) {
          heading.querySelector('h2').innerHTML='RE:SEARCH chúc bạn<span>Giáng sinh An lành</span>';
          timer.hidden=true;
        }
        return;
      }
      const values=[Math.floor(left/86400), Math.floor(left/3600)%24, Math.floor(left/60)%60, left%60];
      numbers.forEach((el,i)=>{
        const value=String(values[i]).padStart(i?2:1,'0');
        if (el.textContent!==value) el.textContent=value;
      });
    }
    function draw(now){
      if (!dialog.open) return;
      frame=requestAnimationFrame(draw);
      const reduced=christmasSnowState.reducedMotion;
      if (now-lastFrame < (reduced ? 500 : 32)) return;
      const dt=reduced?0:Math.min(.05,(now-lastFrame)/1000);
      lastFrame=now;
      const w=canvas.clientWidth, height=canvas.clientHeight;
      const top=heading.offsetHeight, h=height-top;
      if (!w || h<60) return;
      const dpr=Math.min(devicePixelRatio,2);
      if (canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(height*dpr)) {
        canvas.width=Math.round(w*dpr);canvas.height=Math.round(height*dpr);
      }
      ctx.setTransform(dpr,0,0,dpr,0,top*dpr);
      ctx.clearRect(0,-top,w,height);
      if (!christmasTreeState.baseItems.length) buildChristmasTreeGeometry(w<=440);
      state.timeSec+=dt;
      state.rotation=state.timeSec*.12;
      state.starRotation=Math.sin(state.timeSec)*.38;
      state.skyHeight=top;
      const items=christmasTreeState.items;
      if (!rsSnowGlobe.render(ctx,w,h,state,items,dt)) {
        const globe=rsSnowGlobe.begin(ctx,w,h,state.rotation,dt);
        renderChristmasTreeScene(ctx,globe.layout,state.projected,{
          items,rot:state.rotation,starRotation:state.starRotation,timeSec:state.timeSec,
          isDark:true,interactive:true,hitBoxes:state.hitBoxes
        });
        globe.finish(state.hitBoxes);
      }
    }
    dialog.addEventListener('close',()=>{
      rememberClose();
      clearInterval(interval);
      cancelAnimationFrame(frame);
    },{once:true});
    dialog.showModal();
    tick();
    interval=setInterval(tick,1000);
    frame=requestAnimationFrame(draw);
  }
  function schedule(){
    if(document.hidden) {
      document.addEventListener('visibilitychange',schedule,{once:true});
      return;
    }
    show();
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',schedule,{once:true});
  else schedule();
})();
