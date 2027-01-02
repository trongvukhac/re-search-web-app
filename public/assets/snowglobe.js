// Coordinates in glass space, with positive z facing the viewer.
window.rsSnowGlobe = (() => {
  const tau = Math.PI * 2, rand = Math.random;
  const logo = document.querySelector('.brand-logo-light');
  const valley=new Image();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const flakes = Array.from({length:390}, (_,i)=>{
    const a=rand()*tau, r=Math.sqrt(rand())*144;
    return {x:r*Math.cos(a),z:r*Math.sin(a),y:i<145?rand()*240-125:109,
      vx:0,vy:0,vz:0,size:1.15+rand()*1.8,phase:a};
  });
  let lastShake=-Infinity;
  function shake(direction=0) {
    if (performance.now()-lastShake<450) return;
    lastShake=performance.now();
    for(const f of flakes){
      f.vx=direction*120+(rand()-.5)*410;
      f.vz=(rand()-.5)*360;
      f.vy=-90-rand()*505;
    }
  }
  // A deliberate reversal within one drag, independent of rendering frame rate.
  let travel=0, lastMove=0, armed=false, segmentStart=0;
  function startDrag(){ travel=0; armed=false; segmentStart=lastMove=performance.now(); }
  function drag(dx,dy){
    tilt(dy);
    if(reduced.matches || !dx)return;
    const now=performance.now();
    if(now-lastMove>300)startDrag();
    if(dx*travel<0){
      if(Math.abs(travel)>=32)armed=Math.abs(travel)>=.12*(now-segmentStart);
      else if(Math.abs(dx)<4)return;
      segmentStart=lastMove; travel=0;
    }
    travel+=dx;
    if(armed && Math.abs(travel)>=24 && now-segmentStart<300){
      shake(Math.sign(dx));
      armed=false;
    }
    lastMove=now;
  }
  function landscape(ctx,w,h,rotation,skyHeight=0){
    if(!valley.src)valley.src='/public/assets/winter-valley.jpg';
    if(!valley.naturalWidth)return;
    const W=valley.naturalWidth,H=valley.naturalHeight;
    const angle=engine===null ? .32 : pitch;
    const down=Math.max(0,(angle-.32)/1.24);
    const horizon=h*(.70-.76*down);
    const drift=reduced.matches?0:Math.sin(rotation)*.12;
    const width=Math.max(w*1.10,h*1.24);
    const x=(w-width)*(.5+drift);
    const split=Math.round(.699*H);
    ctx.drawImage(valley,0,0,W,split,x,horizon-h*.7-skyHeight,width,h*.7+1+skyHeight);
    ctx.drawImage(valley,0,split,W,H-split,x,horizon,width,h-horizon);
    const scale=Math.min(w/452,(h-47)/525);
    ctx.save();
    ctx.translate(w/2,(h-43-46*scale*Math.cos(angle))/2+
      199*scale*Math.cos(angle)*810/(810+199*Math.sin(angle)));
    ctx.scale(scale,scale*(.24+.66*Math.sin(angle)));
    const shade=ctx.createRadialGradient(0,0,65,0,0,245);
    shade.addColorStop(0,'#04112edb');shade.addColorStop(1,'#09163600');
    ctx.fillStyle=shade;ctx.fillRect(-245,-245,490,490);ctx.restore();
  }
  function update(f,dt,t){
    const drag=Math.exp(-dt*1.75);
    f.vx=f.vx*drag+dt*(23*Math.cos(t*2+f.phase)-f.vz*.6);
    f.vz=f.vz*drag+dt*f.vx*.6;
    f.vy=f.vy*drag+dt*68;
    f.x+=f.vx*dt; f.z+=f.vz*dt; f.y+=f.vy*dt;
    const d=Math.hypot(f.x,f.y,f.z);
    if(d>192){
      const dot=Math.max(0,(f.x*f.vx+f.y*f.vy+f.z*f.vz)*1.36/(d*d));
      for(const k of ['x','y','z']){
        f['v'+k]-=dot*f[k]; f[k]*=192/d;
      }
    }
    if(f.y>110){
      f.y=110; f.vy=0; f.vx*=.6; f.vz*=.6;
    }
  }
  function begin(c,w,h,rot,dt){
    rot = -rot;
    const s=Math.max(.01,Math.min(w/424,(h-42)/476)), x=w/2,y=(h-42)/2-26*s;
    const t=performance.now()/1000;
    c.save(); c.translate(x,y); c.scale(s,s);
    function oval(a,b,rx,ry,color,angle=0){
      c.beginPath(); c.ellipse(a,b,rx,ry,angle,0,tau); c.fillStyle=color; c.fill();
    }
    function stops(g,...colors){
      colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color)); return g;
    }
    const horizontal=(r,...colors)=>stops(c.createLinearGradient(-r,0,r,0),...colors);
    oval(0,239,175,21,stops(c.createRadialGradient(0,239,0,0,239,175),'#06193999','#06193900'));
    c.save();
    oval(0,0,200,200,stops(c.createLinearGradient(0,-200,0,160),'#071932','#15476a','#62aec2','#dcfaff')); c.clip();
    for(let i=0;i<85;i++){
      const a=i*137.508;
      oval(193*Math.sin(a),-185+(i*79)%255,i%3*.4+.5,1,'#fffbddbd');
    }
    for(let i=0;i<26;i++){
      const a=i*tau/26+rot, px=190*Math.cos(a);
      if(Math.sin(a)>0) continue;
      c.fillStyle='#20526988';
      for(let j=0;j<4;j++){
        const py=10+Math.sin(i*36)*25+j*20;
        c.beginPath(); c.moveTo(px,py); c.lineTo(px-14-j*3,py+49); c.lineTo(px+14+j*3,py+49); c.fill();
      }
    }
    oval(0,152,231,88,stops(c.createLinearGradient(0,68,0,172),'#d3efff','#fff','#87b8d8'));
    function figure(a,man){
      const z=Math.sin(a), k=1+z*.14;
      c.save(); c.translate(Math.cos(a)*105,106+z*29); c.scale(k,k);
      oval(0,0,40,7,'#416e9944');
      if(man){
        for(const [b,r] of [[-27,31],[-71,24]]){
          oval(0,b,r,r,stops(c.createRadialGradient(-10,b-10,3,0,b,r),'white','#eefaff','#a4c4df'));
        }
        for(const b of [-33,-20]) oval(0,b,3,3,'#143146');
        c.fillStyle='#ae1631'; c.fillRect(10,-53,10,29);
        oval(0,-51,25,7,'#ed2c3e');
        for(const u of [-10,10]) oval(u,-73,2.9,3.6,'#102136');
        c.fillStyle='#ff8116'; c.beginPath(); c.moveTo(-2,-69);c.lineTo(-19,-63);c.lineTo(2,-63);c.fill();
        c.translate(0,-89);c.rotate(.13);c.fillStyle='#10203a';c.fillRect(-17,-26,34,26);
        c.fillStyle='#d72a39'; c.fillRect(-17,-11,34,9); oval(0,0,28,5,'#122439');
      }else{
        c.lineWidth=3;c.strokeStyle='#efb43f';
        c.beginPath();c.moveTo(30,-2);c.lineTo(-26,-2);c.quadraticCurveTo(-42,-3,-35,-13);c.stroke();
        c.fillStyle='#c41126';c.fillRect(-19,-14,41,11);
        oval(-4,-33,14,16,'#c41126');oval(-4,-49,13,13,'white');
        oval(-4,-51,10,7,'#ffb684');
        for(const u of [-8,0])oval(u,-52,1.5,1.5,'#281e31');
        oval(-4,-63,12,9,'#ce1831');oval(-4,-58,14,3,'white');oval(3,-71,4,4,'white');
        c.beginPath();c.moveTo(-32,-30);c.quadraticCurveTo(-9,-14,29,-39);
        c.lineTo(24,-12);c.lineTo(-21,-12);c.closePath();c.fillStyle='#ad1021';c.fill();c.stroke();
      }
      c.restore();
    }
    const objects=[[rot+Math.PI-.08,true],[rot+.52,false]];
    for(const [a,m] of objects) if(Math.sin(a)<0) figure(a,m);
    for(const f of flakes) update(f,Math.min(.045,dt),t);
    function snow(front){
      for(const f of flakes){
        const z=f.x*Math.sin(rot)+f.z*Math.cos(rot);
        if((z>=0)!==front) continue;
        const u=f.x*Math.cos(rot)-f.z*Math.sin(rot);
        const r=f.size*(1+z*.003)/Math.max(.6,s);
        oval(u,f.y*.98+z*.18,r,r,front?'#ffffffed':'#ffffff99');
      }
    }
    snow(false);
    c.save();
    return {layout:{anchorX:0,baseY:101,treeH:236,treeR:67,isMobile:false},finish(boxes){
      c.restore();
      for(const b of boxes){b.x=x+s*b.x;b.y=y+s*b.y;b.r=Math.max(12,s*b.r)}
      for(const [a,m] of objects) if(Math.sin(a)>=0) figure(a,m);
      c.save(); c.translate(0,134); c.scale(.78,.38); c.translate(0,-190);
      if(logo?.naturalWidth) c.drawImage(logo,-118,173,35,35);
      c.translate(-102,175);c.rotate(-.24);
      c.fillStyle='#ff293f';c.beginPath();c.moveTo(-14,0);c.quadraticCurveTo(-7,-31,24,-9);c.quadraticCurveTo(11,-12,12,0);c.fill();
      oval(24,-8,5,5,'white');oval(0,0,16,4,'white');
      c.restore();
      c.save();c.fillStyle='#a91124';c.font='bold italic 17px Georgia, serif';c.textAlign='center';
      c.fillText('Giáng sinh An lành',17,137,151); c.restore();
      snow(true);
      oval(0,0,200,200,stops(c.createRadialGradient(0,0,148,0,0,200),'#ffffff00','#abecff12','#c1f1ff43','#fcffffc7'));
      c.strokeStyle='#ffffffcc';c.lineWidth=5;c.stroke();
      oval(-122,-122,59,11,'#ffffff85',-.79);
      oval(-169,-59,17,6,'#ffffff96',-1.23);
      oval(169,28,9,53,'#ffffff45',.21);
      c.restore();
      const gold=horizontal(148,'#92501b','#ffeb94','#c47d29','#fff6c9','#a5591a');
      const wood=horizontal(148,'#400e20','#b02936','#690e22','#971b29','#340c1d');
      for(const [v,r,height,color] of [[149,137,10,gold],[158,133,59,wood],[215,145,8,gold],[222,150,12,wood],[234,149,4,gold]]){
        c.fillStyle=color;c.beginPath();c.roundRect(-r,v,r*2,height,5);c.fill();
      }
      c.restore();
    }};
  }
  let engine, pitch=.32;
  function render(ctx,w,h,state,items,dt){
    landscape(ctx,w,h,state.rotation,state.skyHeight);
    if(engine===null)return false;
    try{
      if(!engine){
        engine=window.createWinterScene(window.THREE,flakes,logo);
      }
      for(const f of flakes)update(f,Math.min(dt,.045),state.timeSec);
      engine(ctx,w,h,state.rotation,pitch,reduced.matches?0:state.timeSec,state,items);
      return true;
    }catch(e){
      console.warn('Snow globe fallback',e);
      engine=null;return false;
    }
  }
  function tilt(dy){
    pitch=Math.max(.035,Math.min(1.56,pitch+dy*.008));
  }
  let keepsakeLoaded = false;
  let christmasClientLoading = false;
  function ensureChristmas2026Client() {
    if (christmasClientLoading || typeof window.buildChristmasTreeGeometry === "function") return;
    christmasClientLoading = true;
    const existing = document.querySelector('script[data-rs-event="christmas-2026"]');
    if (existing) return;
    const script = document.createElement("script");
    script.src = "/public/assets/events/christmas-2026/client.js";
    script.defer = true;
    script.dataset.rsEvent = "christmas-2026";
    script.onerror = () => { christmasClientLoading = false; };
    document.head.appendChild(script);
  }
  // The shelf uses the event camera, glass, tree and ornaments without the landscape.
  const shelfState = {projected:[], hitBoxes:[], starRotation:0};
  function keepsake(canvas, degrees) {
    if (!window.THREE || !window.createWinterScene || engine === null) return false;
    if (typeof window.buildChristmasTreeGeometry !== "function" || typeof christmasTreeState === "undefined") {
      ensureChristmas2026Client();
      return false;
    }
    if (!keepsakeLoaded) {
      keepsakeLoaded = true;
      if (typeof window.fetchChristmasTreeData === "function") {
        Promise.resolve(window.fetchChristmasTreeData(false)).catch(() => {});
      }
    }
    if (!christmasTreeState.baseItems.length) window.buildChristmasTreeGeometry(false);
    const ctx = canvas.getContext("2d");
    const rot = degrees*Math.PI/180;
    if (!engine) engine = window.createWinterScene(window.THREE,flakes,logo);
    shelfState.hitBoxes.length = 0;
    ctx.save();
    try {
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.scale(canvas.width/484,canvas.height/498);
      ctx.translate(16,-32);

      engine(ctx,452,572,rot,.32,0,shelfState,christmasTreeState.items);
    } finally { ctx.restore(); }
    return true;
  }
  return {begin,render,tilt,startDrag,drag,keepsake};
})();
