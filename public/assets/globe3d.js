// The studio owns the input canvas. Keep a separate GL context for 2D fallback.
window.createWinterScene = function(T, flakes, logo) {
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(36,1,1,1800);
  const world=new T.Group();
  scene.add(world,new T.HemisphereLight(0xfffaff,0xb1bddd,1.7));
  for(const [x,y,z,intensity] of [[-4,7,4,2],[3,2,-4,2.2]]){
    const sun=new T.DirectionalLight(0xfff5d9,intensity);
    sun.position.set(x,y,z);scene.add(sun);
  }
  const vec=(...a)=>new T.Vector3(...a);
  const sphere=new T.SphereGeometry(1,24,16), cube=new T.BoxGeometry();
  const mat=(color,shine=25)=>new T.MeshPhongMaterial({color,shininess:shine});
  const white=mat(0xf4faff),red=mat(0xb40723,70),gold=mat(0xffae20,65),black=mat(0x14162b);
  function add(parent,geo,m,x,y,z){
    const o=new T.Mesh(geo,m);o.position.set(x,y,z);parent.add(o);return o;
  }
  function ball(parent,m,x,y,z,a,b=a,d=a){
    const o=add(parent,sphere,m,x,y,z);o.scale.set(a,b,d);return o;
  }
  function box(parent,m,x,y,z,a,b,d){
    const o=add(parent,cube,m,x,y,z);o.scale.set(a,b,d);return o;
  }
  function group(x,y,z,parent=world){
    const o=new T.Group();o.position.set(x,y,z);parent.add(o);return o;
  }
  function ring(parent,m,y,r,tube){
    const o=add(parent,new T.TorusGeometry(r,tube,10,80),m,0,y,0);o.rotation.x=Math.PI/2;
    return o;
  }
  const baseProfile=[[0,-199],[183,-199],[189,-196],[191,-189],[190,-182],[172,-135],[169,-117],[166,-111],[0,-111]];
  add(world,new T.LatheGeometry(baseProfile.map(p=>new T.Vector2(...p)),96),red,0,0,0);
  ring(world,gold,-118,169,2.2);ring(world,gold,-125,170,1);
  add(world,new T.CylinderGeometry(165,166,7,96),white,0,-110,0);
  const floor=-106;
  function texture(w,h,draw){
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    draw(canvas.getContext('2d'));
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;return map;
  }
  const shade=texture(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'#27305888');g.addColorStop(1,'#27305800');c.fillStyle=g;c.fillRect(0,0,128,128);
  });
  function decal(map,x,z,w,h){
    const mesh=add(world,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}),x,floor,z);
    mesh.rotation.x=-Math.PI/2;return mesh;
  }
  decal(shade,0,-20,190,160);decal(shade,-94,21,88,74);decal(shade,110,38,106,67);
  function greeting(){
    const map=texture(1024,320,c=>{
      if(logo?.naturalWidth)c.drawImage(logo,30,92,166,166);
      c.translate(109,101);c.rotate(-.25);c.fillStyle='#d21029';c.beginPath();c.moveTo(-69,0);
      c.quadraticCurveTo(-38,-144,112,-39);c.quadraticCurveTo(59,-54,61,0);c.fill();
      c.strokeStyle='#adbdca';c.lineWidth=4;c.fillStyle='white';
      for(const a of [[112,-39,20,20],[0,0,74,16]]){
        c.beginPath();c.ellipse(...a,0,0,Math.PI*2);c.fill();c.stroke();
      }
      c.resetTransform();c.font='bold italic 100px Georgia,serif';c.fillStyle='#aa102b';
      c.fillText('Giáng sinh An lành',209,212,795);
    });
    map.anisotropy=renderer.capabilities.getMaxAnisotropy();
    decal(map,0,92,196,61);
  }
  if(logo?.complete) greeting(); else logo?.addEventListener('load',greeting,{once:true});
  const man=group(-96,floor,23);
  man.rotation.y=.29;
  ball(man,white,0,30,0,32);ball(man,white,0,75,0,24);
  ring(man,red,53,20,6);
  box(man,red,-9,42,27,10,33,5).rotation.x=-.34;
  for(const side of [-1,1]){
    ball(man,black,side*9,79,22,3);
    ball(man,mat(0xff8380),side*14,71,18,4,2.6,2);
    ball(man,mat(0x623321),side*35,44,0,2,21,2).rotation.z=-side*.88;
  }
  for(const y of [22,37])ball(man,black,1,y,31,3);
  add(man,new T.ConeGeometry(4,19,12),mat(0xff6300),0,74,31).rotation.x=Math.PI/2;
  const hat=group(0,94,0,man);hat.rotation.z=.14;
  ball(hat,black,0,0,0,29,3,29);
  add(hat,new T.CylinderGeometry(18,17,24,32),black,0,12,0);
  add(hat,new T.CylinderGeometry(18,18,7,32),red,0,6,0);
  // Tangential placement keeps the runners outside the community gift ring.
  const sled=group(110,floor,38);
  sled.rotation.y=.37;
  const velvet=mat(0x850920),trim=mat(0xffbd35,70);
  function rail(points,r,m){
    const curve=new T.CatmullRomCurve3(points.map(p=>vec(...p)));
    add(sled,new T.TubeGeometry(curve,36,r,8,false),m,0,0,0);
  }
  const outline=new T.Shape();
  outline.moveTo(-31,31);outline.bezierCurveTo(-13,12,8,38,24,42);
  outline.lineTo(30,40);outline.quadraticCurveTo(24,28,25,13);
  outline.lineTo(-20,13);outline.quadraticCurveTo(-32,18,-31,31);
  const panel=new T.ExtrudeGeometry(outline,{depth:2,bevelSize:.65,bevelThickness:.6,bevelSegments:2});
  box(sled,velvet,1,15,0,47,6,29);
  box(sled,red,23,26,0,5,24,30);
  box(sled,red,-23,22,0,5,12,29);
  for(const side of [-1,1]){
    const z=side*15;
    rail([[30,2,z],[0,2,z],[-28,2,z],[-38,9,z],[-36,15,z],[-32,12,z]],1.65,trim);
    for(const x of [-15,16])box(sled,trim,x,8,z,3,13,3).rotation.z=.26;
    add(sled,panel,red,0,0,z-1);
    rail([[-31,31,z],[-18,24,z],[1,28,z],[24,42,z],[30,40,z]],1.65,trim);
    rail([[-30,28,z],[-21,15,z],[25,14,z]],1,trim);
    ball(sled,trim,1,22,z+side*2,3.4);
  }
  // Santa, seated with his mittens resting on the rim.
  const santa=group(-5,20,0,sled);
  santa.rotation.y=-.64;
  ball(santa,red,0,13,0,14,17,12);
  ball(santa,white,0,28,0,13,12,12);
  ball(santa,mat(0xffb78a),0,30,5,11,10,9);
  ball(santa,white,0,22,11,10,9,6);
  for(const side of [-1,1]){
    ball(santa,black,side*4,32,13,1.3);
    ball(santa,white,side*4,26,14,5,2.5,3);
    ball(santa,red,side*13,12,4,5,9,5);
    ball(santa,black,side*14,10,10,5);
  }
  ball(santa,mat(0xf77759),0,28,15,3);
  const cap=group(0,38,0,santa);
  cap.rotation.z=-.2;
  add(cap,new T.ConeGeometry(13,19,24),red,0,9,0);
  ring(cap,white,0,11,3.2);
  ball(cap,white,0,19,0,4.6);
  // The snow bank meets the trunk at the same origin as the tree projection.
  const drift=mat(0xdceaff,6);
  ball(world,drift,0,floor-2,0,18,7,16);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    const radius=10+2*Math.cos(a*3);
    ball(world,white,radius*Math.cos(a),floor-.6,radius*Math.sin(a),
      8+3*Math.cos(a*4),6+2.2*Math.sin(a*3+.4),8);
  }
  const glow=texture(64,64,c=>{
    const g=c.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'#fff');g.addColorStop(.54,'#fffffff5');g.addColorStop(1,'#ffffff00');
    c.fillStyle=g;c.fillRect(0,0,64,64);
  });
  const snowGeo=new T.BufferGeometry(), coords=new T.BufferAttribute(new Float32Array(flakes.length*3),3);
  snowGeo.setAttribute('position',coords);
  const snow=new T.Points(snowGeo,new T.PointsMaterial({color:0xffffff,size:5.6,sizeAttenuation:false,map:glow,transparent:true,depthWrite:false}));
  snow.frustumCulled=false;snow.renderOrder=2;world.add(snow);
  const glass=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}`,
    fragmentShader:`varying vec3 n,v;void main(){
      vec3 N=normalize(n);float rim=pow(1.-max(0.,dot(N,normalize(v))),2.6);
      vec3 R=reflect(-normalize(v),N);
      float a=pow(max(0.,dot(R,normalize(vec3(-.77,.63,.13)))),46.);
      float b=pow(max(0.,dot(R,normalize(vec3(.91,-.28,-.28)))),95.);
      gl_FragColor=vec4(.9,.94,1.,.038+rim*.88+.52*a+.62*b);
    }`
  });
  add(world,new T.SphereGeometry(200,96,64),glass,0,0,0).renderOrder=5;
  // Reproject the original tree, including its community ornaments and hit areas.
  const map=texture(880,880,()=>{});
  map.generateMipmaps=false;map.minFilter=T.LinearFilter;
  const surface=map.image.getContext('2d');
  surface.setTransform(2,0,0,2,440,440);
  const tree=add(scene,new T.PlaneGeometry(440,440),new T.MeshBasicMaterial({
    map,transparent:true,alphaTest:.025
  }),0,0,0);
  let width,height;
  return function(ctx,w,h,rotation,pitch,t,state,items){
    const dpr=Math.min(2,devicePixelRatio);
    if(w!==width||h!==height){
      width=w;height=h;renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);
    }

    const view=Math.min(w/452,(h-47)/525);
    camera.aspect=w/h;camera.fov=2*Math.atan(h/(1620*view))*180/Math.PI;
    camera.position.set(0,810*Math.sin(pitch),810*Math.cos(pitch));
    camera.lookAt(0,0,0);camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[9]=-(43+46*view*Math.cos(pitch))/h;
    world.rotation.y=rotation;
    const treeH=232;
    tree.position.y=floor+.44*treeH;
    tree.quaternion.copy(camera.quaternion);
    surface.clearRect(-220,-220,440,440);
    renderChristmasTreeScene(surface,{
      anchorX:0,baseY:.44*treeH,treeH,treeR:66,isMobile:false,pitch,fov:810
    },state.projected,{
      items,rot:rotation,starRotation:state.starRotation,timeSec:t,
      isDark:christmasTreeState.isDark,interactive:true,
      selectedId:state.selectedId,hoverId:state.hoverId,hitBoxes:state.hitBoxes
    });
    map.needsUpdate=true;
    flakes.forEach((f,i)=>coords.setXYZ(i,f.x,Math.max(-105,-f.y),f.z));
    coords.needsUpdate=true;
    renderer.render(scene,camera);
    ctx.drawImage(renderer.domElement,0,0,w,h);
    const center=tree.position.clone().project(camera);
    const scale=view*810/(810-tree.position.y*Math.sin(pitch));
    for(const b of state.hitBoxes){
      b.x=(center.x+1)*w/2+b.x*scale;
      b.y=(1-center.y)*h/2+b.y*scale;
      b.r=Math.max(13,b.r*scale);
    }
  };
};
