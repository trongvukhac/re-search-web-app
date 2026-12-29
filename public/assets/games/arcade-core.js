(function(){
  "use strict";
  const sizes={merge:[3,4,5,6,7,8],blocks:[5,6,7,8,9,10]};
  const shapes=["0","01","012","0123","01234","0145","014","0489","0125","01456","0156","0459","01246","01245689a"];
  function random(g,n){
    g.rng=(Math.imul(g.rng,1664525)+1013904223)>>>0;
    return Math.floor(g.rng*n/4294967296);
  }
  function spawn(g){
    const empty=g.cells.flatMap((x,i)=>x?[]:[i]);
    if(empty.length){
      const index=empty[random(g,empty.length)];
      g.cells[index]=random(g,10)?2:4;
      return index;
    }
  }
  function hand(g){
    g.hand=Array.from({length:3},()=>{
      const code=shapes[random(g,shapes.length)];
      let points=Array.from(code,c=>[parseInt(c,16)%4,Math.floor(parseInt(c,16)/4)]);
      if(code==="01234")points=[[0,0],[1,0],[2,0],[3,0],[4,0]];
      for(let r=random(g,4);r>0;r--)points=points.map(([x,y])=>[-y,x]);
      const left=Math.min(...points.map(p=>p[0])),top=Math.min(...points.map(p=>p[1]));
      return {color:random(g,6)+1,points:points.map(([x,y])=>[x-left,y-top])};
    });
  }
  function create(key,n,seed){
    if(!Object.hasOwn(sizes,key)||!sizes[key].includes(n)) throw Error("Cỡ bàn không hợp lệ");
    const g={key,n,rng:seed,score:0,over:false,cells:Array(n*n).fill(0)};
    if(key==="merge"){spawn(g);spawn(g);}else hand(g);
    return g;
  }
  function fits(g,p,i){
    return Boolean(p && i>=0 && i<g.cells.length && p.points.every(([x,y])=>{
      const col=i%g.n+x, row=Math.floor(i/g.n)+y;
      return col>=0 && col<g.n && row>=0 && row<g.n && g.cells[i+x+y*g.n]===0;
    }));
  }
  function canPieceFitAnywhere(g,p){
    if(!p)return false;
    for(let i=0;i<g.cells.length;i++)if(fits(g,p,i))return true;
    return false;
  }
  function previewBlocks(g,p,i){
    if(!fits(g,p,i))return null;
    const {n,cells}=g;
    const placed=p.points.map(([x,y])=>i+x+y*n);
    const placedSet=new Set(placed);
    const willClearRows=[],willClearCols=[],willClearCells=new Set();
    for(let r=0;r<n;r++){
      let fullRow=true,fullCol=true;
      for(let j=0;j<n;j++){
        const rIdx=r*n+j,cIdx=j*n+r;
        if(!cells[rIdx]&&!placedSet.has(rIdx))fullRow=false;
        if(!cells[cIdx]&&!placedSet.has(cIdx))fullCol=false;
      }
      if(fullRow){
        willClearRows.push(r);
        for(let j=0;j<n;j++)willClearCells.add(r*n+j);
      }
      if(fullCol){
        willClearCols.push(r);
        for(let j=0;j<n;j++)willClearCells.add(j*n+r);
      }
    }
    return {placed,willClearRows,willClearCols,willClearCells,linesCount:willClearRows.length+willClearCols.length};
  }
  function move(g,a,fx){
    if(g.over||!Number.isInteger(a)||a<0)return false;
    const {n,cells:b}=g;
    if(g.key==="merge"){
      if(a>3)return false;
      let changed=false;
      if(fx && !fx.mergedValues)fx.mergedValues=[];
      for(let i=0;i<n;i++){
        const line=Array.from({length:n},(_,j)=>a%2?j*n+i:i*n+j);
        if(a>=2)line.reverse();
        const sources=fx && line.filter(k=>b[k]);
        const values=line.map(k=>b[k]).filter(Boolean), out=[];
        for(let k=0;k<values.length;k++){
          const dest=line[out.length];
          if(fx && sources[k]!==dest)fx.slides.push([sources[k],dest]);
          if(values[k]===values[k+1]){
            const mergedVal=values[k]*2;
            if(fx){
              fx.slides.push([sources[k+1],dest]);
              fx.merged.push(dest);
              fx.mergedValues.push([dest,mergedVal]);
            }
            out.push(mergedVal);g.score+=mergedVal;k++;}
          else out.push(values[k]);
        }
        line.forEach((k,j)=>{const v=out[j]||0;if(b[k]!==v)changed=true;b[k]=v;});
      }
      if(!changed)return false;
      const fresh=spawn(g);
      if(fx){
        fx.fresh=fresh;
        fx.maxTile=Math.max(...b);
      }
      g.over=!b.some((v,k)=>!v||v===b[k+n]||(k%n!==n-1&&v===b[k+1]));
    }else{
      const slot=Math.floor(a/b.length),i=a%b.length,p=g.hand[slot];
      if(!fits(g,p,i))return false;
      p.points.forEach(([x,y])=>b[i+x+n*y]=p.color);
      g.hand[slot]=null;
      const clear=new Set();
      const clearedRows=[],clearedCols=[];
      let lines=0;
      for(let r=0;r<n;r++)for(const col of [false,true]){
        const ids=Array.from({length:n},(_,j)=>col?j*n+r:r*n+j);
        if(ids.every(k=>b[k])){
          ids.forEach(k=>clear.add(k));
          lines++;
          if(col)clearedCols.push(r);else clearedRows.push(r);
        }
      }
      g.score+=p.points.length+10*lines*lines;
      if(fx){
        fx.placedColor=p.color;
        fx.placed=p.points.map(([x,y])=>i+x+n*y);
        fx.cleared=Array.from(clear,k=>[k,b[k]]);
        fx.clearedRows=clearedRows;
        fx.clearedCols=clearedCols;
        fx.linesCount=lines;
      }
      clear.forEach(k=>b[k]=0);
      if(fx)fx.boardCleared=lines>0 && b.every(v=>v===0);
      if(!g.hand.some(Boolean))hand(g);
      if(fx)fx.refill=g.hand.every(Boolean);
      g.over=!g.hand.some(piece=>piece&&b.some((_,k)=>fits(g,piece,k)));
    }
    return true;
  }
  const api={create,move,fits,canPieceFitAnywhere,previewBlocks,sizes};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else window.rsArcadeCore=api;
})();
