(() => {
  const tau = Math.PI * 2;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const orb = new Image();
  orb.src = '/public/assets/items/ngoc-luu-thuy.webp?v=5';
  const water = new Image();
  water.src = '/covers/luu-thuy-lap-lanh.webp';

  function paint(c, width, top, scale, time) {
    if (!orb.naturalWidth) return false;
    time = Math.floor(time/40)*40;
    const w = width / scale, p = tau*time/1600;
    c.save();
    c.translate(0, top);
    c.scale(scale,scale);
    const gradient = (colors) => {
      const g = c.createLinearGradient(0,36,0,184);
      colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
      return g;
    };
    const glow = (x,y,r,color) => {
      const g = c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,color);g.addColorStop(1,'#40edff00');
      c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
    };
    const star = (x,y,r) => {
      glow(x,y,r*1.8,'#a2ffffdd');
      c.save();c.translate(x,y);c.scale(r,r);
      c.beginPath();c.moveTo(0,-1);
      for(let j=0;j<4;j++){c.quadraticCurveTo(.08,-.09,.82,0);c.rotate(Math.PI/2)}
      c.fillStyle='#fff';c.fill();c.restore();
    };
    c.beginPath();c.roundRect(24,36,w-34,148,74);
    c.fillStyle=gradient(['#71f2fa','#218fc8','#075994','#10448b','#1072bb','#60f7ef']);
    c.fill();
    c.lineWidth=5;c.strokeStyle=gradient(['#fff','#97fff6','#4cbbff','#f6ffff']);c.stroke();
    c.save();c.clip();
    if(water.naturalWidth){
      c.save();
      c.globalAlpha=.56;
      c.drawImage(water,24,16,w-34,205);
      c.globalAlpha=1;
      c.fillStyle=gradient(['#002c5800','#03386633','#052550bd','#06336273','#00526400']);
      c.fillRect(24,36,w-34,148);
      c.restore();
    }
    glow(156,100,160,'#09ffe79c');
    glow(w-76,147,140,'#70faff9c');
    c.fillStyle=gradient(['#ffffff7d','#ffffff09','#ffffff00']);
    c.beginPath();c.ellipse(w*.5,32,w*.55,46,0,0,tau);c.fill();
    for(let j=0;j<3;j++){
      c.beginPath();
      for(let x=0;x<=w;x+=3){
        const y=165+5*j+7*Math.sin(x*.041-p+j*1.7)+3*Math.sin(x*.081+p);
        c.lineTo(x,y);
      }
      c.strokeStyle=['#affff5','#39ffee','#fff4a6'][j];c.lineWidth=3;c.stroke();
      c.lineTo(w,190);c.lineTo(0,190);c.fillStyle='#63fff42f';c.fill();
    }
    for(let i=0;i<14;i++){
      const x=185+(w-234)*i/14;
      const y=i%2?55:161;
      star(x,y,1+8*((1+Math.sin(p+i*5))/2)**4);
    }
    c.restore();
    const y=109-9*Math.sin(p);
    glow(105,y,109,'#b5ffff');
    c.drawImage(orb,0,y-100,207,207);
    for(let i=0;i<10;i++){
      const t=(time/1600+i*.31)%1;
      const x=(i%2?w-30-(i%4)*7:39+i*12)+8*Math.sin(t*tau+i);
      const cy=164-145*t;
      c.save();c.globalAlpha=Math.sin(t*Math.PI);
      const r=(5+i%3*3)*(.65+.5*t);
      glow(x,cy,r*2,'#50fffac0');
      const g=c.createRadialGradient(x-r*.3,cy-r*.4,0,x,cy,r);
      g.addColorStop(0,'#fff');g.addColorStop(.3,'#9affff');g.addColorStop(.73,'#03baff77');g.addColorStop(1,'#e4ffff');
      c.beginPath();c.arc(x,cy,r,0,tau);c.fillStyle=g;c.fill();c.restore();
    }
    star(79+34*Math.cos(p),y-47+16*Math.sin(p),12+7*Math.sin(p));
    star(w-46,52,11+9*Math.cos(p));
    const t=time/1600%1;
    star(158+(w-217)*t,166+6*Math.sin(6*tau*t),1+15*Math.sin(t*Math.PI));
    c.restore();
    return true;
  }
  window.paintTideBadge = paint;
  customElements.define('tide-crest', class extends HTMLElement {
    connectedCallback() {
      const canvas=document.createElement('canvas');
      canvas.width=680;canvas.height=220;
      const ctx=canvas.getContext('2d');
      const fallback=this.previousElementSibling;
      let last=-100;
      const draw=time=>{
        if(Math.floor(time/40)!==Math.floor(last/40) || reduced.matches){
          last=time;
          ctx.clearRect(0,0,680,220);
          fallback.hidden=paint(ctx,680,0,1,time);
        }
        if(!reduced.matches)this.tick=requestAnimationFrame(draw);
      };
      this.replaceChildren(canvas);
      this.refresh=()=>{
        cancelAnimationFrame(this.tick);
        if(this.visible && orb.naturalWidth)draw(reduced.matches?0:performance.now());
      };
      this.observer=new IntersectionObserver(([entry])=>{
        this.visible=entry.isIntersecting;
        this.refresh();
      });
      this.observer.observe(this);
      orb.addEventListener('load',this.refresh);
      water.addEventListener('load',this.refresh);
      reduced.addEventListener('change',this.refresh);
    }
    disconnectedCallback(){
      this.observer.disconnect();
      orb.removeEventListener('load',this.refresh);
      water.removeEventListener('load',this.refresh);
      reduced.removeEventListener('change',this.refresh);
      cancelAnimationFrame(this.tick);
    }
  });
})();
