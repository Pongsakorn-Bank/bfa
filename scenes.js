// Interactive 3D for the home page: "Step into the photo" and "One season, four terms".
import * as THREE from 'three';
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches,clamp=(v,a,b)=>Math.min(b,Math.max(a,v));

// Renderer that follows its box and only draws while it is on screen
function stage(canvas,draw,resize){
  const r=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});r.setPixelRatio(Math.min(devicePixelRatio,2));
  let on=false,last=0;
  const fit=()=>{const w=canvas.clientWidth,h=canvas.clientHeight;if(w&&h){r.setSize(w,h,false);resize(w/h)}};
  const loop=t=>{if(!on)return;draw(Math.min(.04,(t-last)/1000||0),t/1000);last=t;requestAnimationFrame(loop)};
  new ResizeObserver(fit).observe(canvas);fit();
  new IntersectionObserver(([e])=>{const was=on;on=e.isIntersecting;if(on&&!was)requestAnimationFrame(t=>{last=t;loop(t)})}).observe(canvas);
  return r;
}
const canvasTex=(w,h,paint)=>{const c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t};

// Football skin: twelve pentagons and twenty hexagons with stitched seams
const football=(panel,base,seam)=>canvasTex(1024,512,(g,w,h)=>{
  const f=(1+Math.sqrt(5))/2,five=[],six=[],N=(...v)=>new THREE.Vector3(...v).normalize();
  for(const a of[1,-1])for(const b of[1,-1]){five.push(N(0,a,b*f),N(a,b*f,0),N(b*f,0,a));six.push(N(0,a/f,b*f),N(a/f,b*f,0),N(b*f,0,a/f));for(const c of[1,-1])six.push(N(a,b,c))}
  const d=g.createImageData(w,h),v=new THREE.Vector3();
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=x/w*Math.PI*2,t=y/h*Math.PI;v.set(-Math.cos(p)*Math.sin(t),Math.cos(t),Math.sin(p)*Math.sin(t));
    let one=0,two=0,pent=false;const see=(n,k,is)=>{const q=n.dot(v)/k;if(q>one){two=one;one=q;pent=is}else if(q>two)two=q};five.forEach(n=>see(n,.9393,true));six.forEach(n=>see(n,.9149,false));
    d.data.set([...(one-two<.012?seam:pent?panel:base),255],(y*w+x)*4)}
  g.putImageData(d,0,0)});

/* ---- A photo you can step into ----
   The photo is projected from the place it was taken onto a pitch, a fence and the player,
   so the first view matches the photo and every other view has real depth. */
export async function photo(root){
  const canvas=root.querySelector('canvas'),note=root.querySelector('[data-score]'),loader=new THREE.TextureLoader();
  const [pitch,player]=await Promise.all(['images/kick-pitch.jpg','images/kick-player.webp'].map(u=>loader.loadAsync(u)));
  for(const t of[pitch,player]){t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8}
  pitch.wrapS=pitch.wrapT=THREE.MirroredRepeatWrapping;
  const FOV=28,RATIO=1.5,shotCam=new THREE.PerspectiveCamera(FOV,RATIO,.1,100);
  shotCam.position.set(0,1.2,0);shotCam.rotation.x=-THREE.MathUtils.degToRad(5.4);shotCam.updateMatrixWorld();
  // where a point of the photo (0..1 from top left) meets a plane
  const hit=(u,v,plane)=>{const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(u*2-1,1-v*2),shotCam);return ray.ray.intersectPlane(plane,new THREE.Vector3())};
  const ground=new THREE.Plane(new THREE.Vector3(0,1,0),0),upright=z=>new THREE.Plane(new THREE.Vector3(0,0,1),-z);
  const foot=hit(.49,.893,ground),wallZ=hit(.5,.43,ground).z,pz=foot.z;
  const projected=(map,cut)=>new THREE.ShaderMaterial({transparent:cut,uniforms:{map:{value:map},m:{value:new THREE.Matrix4().multiplyMatrices(shotCam.projectionMatrix,shotCam.matrixWorldInverse)}},
    vertexShader:'uniform mat4 m;varying vec4 q;void main(){vec4 w=modelMatrix*vec4(position,1.);q=m*w;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:`uniform sampler2D map;varying vec4 q;void main(){vec4 c=texture2D(map,q.xy/q.w*.5+.5);${cut?'if(c.a<.03)discard;':''}gl_FragColor=c;\n#include <colorspace_fragment>\n}`});
  const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(FOV,RATIO,.1,100);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(60,-wallZ-1.4),projected(pitch));floor.rotation.x=-Math.PI/2;floor.position.z=(wallZ-1.4)/2;
  const wall=new THREE.Mesh(new THREE.PlaneGeometry(60,14),projected(pitch));wall.position.set(0,7,wallZ);scene.add(floor,wall);

  // the player: a cutout with gentle relief, thicker towards the middle of the body
  const box={u0:.335,u1:.635,v0:.3,v1:.91},a=hit(box.u0,box.v0,upright(pz)),b=hit(box.u1,box.v1,upright(pz)),NX=70,NY=110;
  const geo=new THREE.PlaneGeometry(b.x-a.x,a.y-b.y,NX,NY);
  {const c=document.createElement('canvas');c.width=NX+1;c.height=NY+1;const g=c.getContext('2d',{willReadFrequently:true}),i=player.image;g.filter='blur(2.5px)';
   g.drawImage(i,box.u0*i.width,box.v0*i.height,(box.u1-box.u0)*i.width,(box.v1-box.v0)*i.height,0,0,c.width,c.height);
   const d=g.getImageData(0,0,c.width,c.height).data,p=geo.attributes.position;for(let k=0;k<p.count;k++)p.setZ(k,.07*Math.sqrt(clamp((d[k*4+3]/255-.35)/.65,0,1)))}
  const kid=new THREE.Mesh(geo,projected(player,true));kid.position.set((a.x+b.x)/2,(a.y+b.y)/2,pz);kid.renderOrder=2;scene.add(kid);

  const blob=canvasTex(128,128,(g,w)=>{const r=g.createRadialGradient(64,64,4,64,64,62);r.addColorStop(0,'rgba(2,12,6,.75)');r.addColorStop(1,'rgba(2,12,6,0)');g.fillStyle=r;g.fillRect(0,0,w,w)});
  const shadow=(x,z,w,d)=>{const s=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshBasicMaterial({map:blob,transparent:true,depthWrite:false}));s.rotation.x=-Math.PI/2;s.position.set(x,.006,z);s.renderOrder=1;scene.add(s);return s};
  shadow(foot.x,pz+.02,.5,.28);

  // the ball: red and cream, like the one in the photo
  const skin=football([190,24,36],[240,226,188],[120,84,60]);
  const home=hit(.568,.79,upright(pz+.12)),R=.118,ball=new THREE.Mesh(new THREE.SphereGeometry(R,40,28),new THREE.MeshStandardMaterial({map:skin,roughness:.6}));ball.position.copy(home);ball.rotation.set(.5,.4,.2);
  const grab=new THREE.Mesh(new THREE.SphereGeometry(R*2.1),new THREE.MeshBasicMaterial({visible:false}));ball.add(grab);const under=shadow(home.x,home.z,.34,.34);
  const sun=new THREE.DirectionalLight('#fff4dc',2.2);sun.position.set(-3,6,2);scene.add(ball,sun,new THREE.HemisphereLight('#eaf3ff','#2c5a34',1.7));

  let yaw=0,pitchUp=0,ty=0,tp=0,drag=null,live=false,idle=0,ups=0,best=0;const v=new THREE.Vector3(),pivot=new THREE.Vector3(foot.x*.5,.65,pz),off=shotCam.position.clone().sub(pivot),q0=shotCam.quaternion.clone(),q=new THREE.Quaternion(),e=new THREE.Euler(0,0,0,'YXZ');
  const say=()=>{note.textContent=ups?`${ups} keep-up${ups>1?'s':''} in a row. Best: ${best}.`:best?`Best: ${best}. Tap the ball to go again.`:'Drag to look around. Tap the ball to keep it up.'};
  const kick=()=>{live=true;idle=0;ups++;best=Math.max(best,ups);v.set((home.x-ball.position.x)*1.1+(Math.random()-.5)*.55,Math.sqrt(13.2*Math.max(.3,1.12-ball.position.y)),(home.z-ball.position.z)*1.1+(Math.random()-.5)*.3);say()};
  function draw(dt){
    if(live){v.y-=6.6*dt;ball.position.addScaledVector(v,dt);ball.rotation.x+=v.y*dt*1.4+dt*2;ball.rotation.z-=v.x*dt/R;
      if(ball.position.y<R){ball.position.y=R;if(ups){ups=0;say()}v.y=Math.abs(v.y)>.7?-v.y*.55:0;v.x*=.75;v.z*=.75}
      if(!ups&&v.y===0&&(idle+=dt)>1.4){live=false}}
    else ball.position.lerp(home,1-Math.exp(-dt*5));
    const h=ball.position.y;under.position.set(ball.position.x,.007,ball.position.z);under.scale.setScalar(1+h*.5);under.material.opacity=clamp(1-h*.55,.15,1);
    const s=calm?1:1-Math.exp(-dt*7);yaw+=(ty-yaw)*s;pitchUp+=(tp-pitchUp)*s;
    e.set(-pitchUp,yaw,0);q.setFromEuler(e);cam.position.copy(off).applyQuaternion(q).add(pivot);cam.quaternion.copy(q).multiply(q0);
    r.render(scene,cam)}
  // wide boxes crop the photo from the top, so the feet and the ball stay in view
  const aspect=x=>{if(x>RATIO){cam.aspect=RATIO;const h=1/RATIO,v=1/x;cam.setViewOffset(1,h,0,(h-v)*.88,1,v)}else{cam.clearViewOffset();cam.aspect=x}cam.updateProjectionMatrix()};
  const r=stage(canvas,draw,aspect),ray=new THREE.Raycaster();
  const over=ev=>{const b=canvas.getBoundingClientRect();ray.setFromCamera(new THREE.Vector2((ev.clientX-b.left)/b.width*2-1,1-(ev.clientY-b.top)/b.height*2),cam);return ray.intersectObject(grab).length>0};
  const turn=(x,y)=>{ty=clamp(x,-.42,.42);tp=clamp(y,-.03,.2)};
  canvas.onpointerdown=ev=>{if(over(ev)){kick();return}drag=[ev.clientX,ev.clientY,ty,tp];canvas.setPointerCapture(ev.pointerId)};
  canvas.onpointermove=ev=>{if(drag)turn(drag[2]-(ev.clientX-drag[0])*.0022,drag[3]+(ev.clientY-drag[1])*.0016);else canvas.style.cursor=over(ev)?'pointer':'grab'};
  canvas.onpointerup=canvas.onpointercancel=()=>{drag=null};
  canvas.onkeydown=ev=>{const d={ArrowLeft:[.1,0],ArrowRight:[-.1,0],ArrowUp:[0,.06],ArrowDown:[0,-.06]}[ev.key];if(d){ev.preventDefault();turn(ty+d[0],tp+d[1])}};
  root.querySelector('[data-kick]').onclick=kick;root.querySelector('[data-reset]').onclick=()=>turn(0,0);say();root.classList.add('ready');
}

/* ---- What happens in the breaks ----
   Each returns a group standing on its block (x runs along the season, z outwards)
   and a function that moves it: t is the time, k is 0 when resting and 1 when chosen. */
const paint=(color,rough=.7,more={})=>new THREE.MeshStandardMaterial({color,roughness:rough,...more});
const put=(g,geo,mat,x,y,z,sx=1,sy=sx,sz=sx)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);g.add(m);return m};
const seeds=n=>Array.from({length:n},()=>[Math.random(),Math.random(),Math.random(),Math.random()]);
function drops(n,size,color){
  const dot=canvasTex(64,64,g=>{const q=g.createRadialGradient(32,32,2,32,32,31);q.addColorStop(0,'#fff');q.addColorStop(.55,'rgba(255,255,255,.9)');q.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=q;g.fillRect(0,0,64,64)});
  const geo=new THREE.BufferGeometry(),pos=new Float32Array(n*3);geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  const m=new THREE.Points(geo,new THREE.PointsMaterial({map:dot,color,size,transparent:true,depthWrite:false}));m.frustumCulled=false;m.raycast=()=>{};
  return {m,zoom:z=>{m.material.size=size*z},set:(i,x,y,z)=>{pos[i*3]=x;pos[i*3+1]=y;pos[i*3+2]=z},done:()=>{geo.attributes.position.needsUpdate=true}};
}
function winter(){
  const g=new THREE.Group(),ball=new THREE.SphereGeometry(1,20,14),snow=paint('#ffffff',.95),pine=paint('#1c6b47',.9),coal=paint('#141a33'),cone=new THREE.ConeGeometry(1,1,9);
  for(const [x,z,a] of[[-.36,4.32,.24],[.4,4.25,.2],[-.3,3.05,.2],[.3,3.35,.26],[0,3.6,.22],[.02,4.45,.16],[-.38,3.75,.17]])put(g,ball,snow,x,0,z,a,a*.42,a);
  for(const [x,z,h] of[[.27,3.12,.95],[.43,3.95,.68]]){put(g,new THREE.CylinderGeometry(.035,.045,.16,8),paint('#6b4630'),x,.08,z);for(let i=0;i<3;i++){const w=h*(.27-.065*i),y=.18+h*(.17+.24*i);put(g,cone,pine,x,y,z,w,h*.36,w);put(g,cone,snow,x,y+h*.1,z,w*.62,h*.19,w*.62)}}
  // snowman with a BFA blue scarf
  const m=new THREE.Group();put(m,ball,snow,0,.17,0,.2);put(m,ball,snow,0,.43,0,.145);put(m,ball,snow,0,.645,0,.108);
  put(m,new THREE.TorusGeometry(.105,.03,10,24),paint('#1623e6'),0,.55,0).rotation.x=Math.PI/2;put(m,new THREE.BoxGeometry(.055,.17,.03),paint('#1623e6'),.06,.46,.135).rotation.z=.15;
  for(const x of[-.038,.038])put(m,ball,coal,x,.675,.097,.014);for(const y of[.4,.47])put(m,ball,coal,0,y,.143,.013);
  const nose=put(m,cone,paint('#f08a24'),0,.645,.15,.02,.11,.02);nose.rotation.x=Math.PI/2;
  m.position.set(-.27,.02,3.6);m.rotation.y=.25;m.scale.setScalar(1.12);g.add(m);
  const n=340,f=drops(n,.17,'#ffffff'),s=seeds(n),TOP=2.5;g.add(f.m);
  return {g,zoom:f.zoom,step(t,k){for(let i=0;i<n;i++){const [a,b,c,d]=s[i],y=TOP*(1-((t*(.13+.09*d)+c)%1)),wide=1.15+k*.75;f.set(i,(a-.5)*wide+Math.sin(t*.9+d*20)*.07,y,2.7+b*1.95+Math.cos(t*.7+a*20)*.06)}
    f.m.geometry.setDrawRange(0,Math.round(n*(.4+.6*k)));f.done();m.rotation.z=Math.sin(t*2.2)*.05*k}};
}
function songkran(){
  const g=new THREE.Group(),Z=3.5,silver=paint('#dfe6f2',.22,{metalness:.55}),water=paint('#4fc8f7',.12);
  // the silver bowl used to scoop water
  const bowl=new THREE.LatheGeometry([[.001,0],[.1,.005],[.16,.06],[.205,.17],[.225,.185],[.215,.2],[.19,.18],[.14,.07],[.001,.03]].map(q=>new THREE.Vector2(...q)),36);silver.side=THREE.DoubleSide;put(g,bowl,silver,0,0,Z);
  const pool=put(g,new THREE.CircleGeometry(.185,30),water,0,.155,Z);pool.rotation.x=-Math.PI/2;
  // two toy water guns, one from each side
  const box=new THREE.BoxGeometry(1,1,1),tube=new THREE.CylinderGeometry(1,1,1,18),gun=(body,tank,side)=>{const a=new THREE.Group(),b=paint(body,.4),c=paint(tank,.25);
    put(a,box,b,-.12,0,0,.5,.15,.12);put(a,tube,b,.2,.01,0,.05,.22,.05).rotation.z=Math.PI/2;put(a,tube,paint('#ffffff',.4),.33,.01,0,.032,.06,.032).rotation.z=Math.PI/2;
    put(a,tube,c,-.14,.15,0,.085,.32,.085).rotation.z=Math.PI/2;put(a,box,b,-.24,-.15,0,.1,.22,.09).rotation.z=-.25;put(a,box,c,-.06,-.11,0,.03,.09,.04);
    a.rotation.order='YZX';a.rotation.y=side<0?0:Math.PI;a.rotation.z=.3;a.userData.side=side;g.add(a);return a};
  const guns=[gun('#e0141f','#ffd23c',-1),gun('#ff7a1a','#38e08a',1)];
  const JET=230,SPL=280,n=JET*2+SPL,f=drops(n,.2,'#bfeeff'),s=seeds(n);g.add(f.m);
  const T=.62,G=6,X=1.02,Y=1.12;
  return {g,zoom:f.zoom,step(t,k){
    guns.forEach((a,j)=>{const kick=Math.sin(t*26+j*2)*.012*k,d=a.userData.side;a.position.set(d*(X+.36+kick),Y-.1,Z);a.scale.setScalar(Math.max(.001,k));a.visible=k>.02});
    for(let i=0;i<JET*2;i++){const d=i<JET?-1:1,[a,b,c]=s[i],q=(t/T+a)%1,u=q*T,vy=(.2-Y+.5*G*T*T)/T,on=k>.55&&Math.sin(t*2.1+(d>0?1.6:0))>-.88;
      if(on)f.set(i,d*X*(1-q)+(b-.5)*.1*q,Y+vy*u-.5*G*u*u+(c-.5)*.09*q,Z+(b+c-1)*.12*q);else f.set(i,0,-50,0)}
    for(let i=0;i<SPL;i++){const [a,b,c,d]=s[JET*2+i],q=(t*(1.05+.4*d)+a)%1,w=b*Math.PI*2,out=(.1+.5*c)*(.4+.75*k),up=(1.1+1.5*d)*(.55+.6*k),u=q*.8;
      f.set(JET*2+i,Math.cos(w)*out*q,Math.max(.02,.17+up*u-3.1*u*u),Z+Math.sin(w)*out*q)}
    f.done();pool.position.y=.155+Math.sin(t*9)*.006}};
}

/* ---- The season as a ring of pitch: one mowing stripe for each week ---- */
export function season(root,parts){
  const canvas=root.querySelector('canvas'),buttons=[...root.querySelectorAll('[data-part]')],DAY=864e5,day=s=>Date.parse(s+'T00:00:00Z')/DAY,first=day(parts[0].from),TAU=Math.PI*2,at=d=>(d-first)/365*TAU;
  const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(30,1,.1,100),ring=new THREE.Group(),R0=2.7,R1=4.6;scene.add(ring);
  const sector=(a0,a1,r0,r1,h,color,y=0)=>{const n=Math.max(2,Math.ceil((a1-a0)*40)),p=[];for(let i=0;i<=n;i++){const a=a0+(a1-a0)*i/n;p.push([Math.sin(a)*r1,-Math.cos(a)*r1])}for(let i=n;i>=0;i--){const a=a0+(a1-a0)*i/n;p.push([Math.sin(a)*r0,-Math.cos(a)*r0])}
    const g=new THREE.ExtrudeGeometry(new THREE.Shape(p.map(q=>new THREE.Vector2(...q))),{depth:h,bevelEnabled:false});g.rotateX(-Math.PI/2);const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color,roughness:.85}));m.position.y=y;return m};
  const flat=(t,w,h,a,r,y)=>{const g=new THREE.Group(),m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:t,transparent:true,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.set(0,y,r);g.rotation.y=a;g.add(m);return g};
  const word=t=>canvasTex(256,256,(g)=>{g.fillStyle='#fff';g.font='300 230px "Ysabeau Office",Optima,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(t,128,138)});
  const H=.34,gap=.012;
  const blocks=parts.map((p,i)=>{const g=new THREE.Group(),a0=at(day(p.from)),a1=at(day(p.to)+1);g.userData={a0,a1,mid:(a0+a1)/2,i};
    if(p.term){for(let w=0;w<p.weeks;w++){const s=(a1-a0-gap*2)/p.weeks;g.add(sector(a0+gap+s*w,a0+gap+s*(w+1),R0,R1,H,w%2?'#2f9e4f':'#23843f'))}
      const L=.035,y=H+.002,line=(...x)=>g.add(sector(...x,.004,'#ffffff',y));line(a0+.035,a1-.035,R1-.12,R1-.12+L);line(a0+.035,a1-.035,R0+.09,R0+.09+L);for(const a of[a0+.035,a1-.035-L/3.6])line(a,a+L/3.6,R0+.09,R1-.085);
      g.add(flat(word(String(p.term)),1.35,1.35,(a0+a1)/2,3.62,H+.012))}
    else{g.add(sector(a0+gap,a1-gap,R0,R1,.16,p.color));const fx=p.play==='snow'?winter():songkran();fx.g.position.y=.16;const turnTo=new THREE.Group();turnTo.rotation.y=(a0+a1)/2;turnTo.add(fx.g);g.add(turnTo);g.userData.fx=fx;g.userData.k=0}
    ring.add(g);return g});
  ring.add(sector(blocks.at(-1).userData.a1+gap,TAU-gap,R0,R1,.03,'#1d2a74'));
  // today: a red pennant. The ball marks the part you are reading about.
  const now=(Date.now()/DAY)+7/24,today=now>=first&&now<=day(parts.at(-1).to)+1?at(now):null; // Bangkok time
  if(today!==null){const f=new THREE.Group(),pole=new THREE.Mesh(new THREE.CylinderGeometry(.022,.022,1.15,12),new THREE.MeshStandardMaterial({color:'#fff'})),t=new THREE.Shape([[0,0],[.52,-.17],[0,-.34]].map(p=>new THREE.Vector2(...p))),k=new THREE.Mesh(new THREE.ShapeGeometry(t),new THREE.MeshBasicMaterial({color:'#e0141f',side:2}));pole.position.y=.575;k.position.y=1.15;f.add(pole,k);f.position.set(Math.sin(today)*(R0+.16),.16,Math.cos(today)*(R0+.16));f.rotation.y=today;ring.add(f)}
  const BR=.24,ball=new THREE.Mesh(new THREE.SphereGeometry(BR,36,24),new THREE.MeshStandardMaterial({roughness:.45,map:football([22,35,230],[255,255,255],[120,130,190])}));
  const carrier=new THREE.Group();carrier.add(ball);ball.position.set(0,0,4.12);ring.add(carrier);
  const sun=new THREE.DirectionalLight('#ffffff',2.6);sun.position.set(-4,8,5);scene.add(sun,new THREE.HemisphereLight('#dfe6ff','#1a2570',1.9));

  let sel=-1,turn=0,goal=0,roll=0,rollGoal=0,drag=null;const wrap=a=>((a+Math.PI)%TAU+TAU)%TAU-Math.PI,rest=u=>u.a0+Math.min(.16,(u.a1-u.a0)/2);
  function pick(i,spin=true){sel=i;const u=blocks[i].userData;if(spin)goal=turn+wrap(u.mid-turn);rollGoal=rest(u);buttons.forEach((b,j)=>b.setAttribute('aria-pressed',j===i))}
  const eye=new THREE.Vector3(),far=new THREE.Vector3(0,-.1,.5),close=new THREE.Vector3(0,.62,3.3),look=new THREE.Vector3();let zoom=0;
  function draw(dt,t){const s=calm?1:1-Math.exp(-dt*4.5);
    // breaks are short, so the camera moves in to show them
    zoom+=((parts[sel].term||drag?0:1)-zoom)*(calm?1:1-Math.exp(-dt*3));cam.position.copy(eye);cam.zoom=1+zoom*1.05;cam.lookAt(look.lerpVectors(far,close,zoom));cam.updateProjectionMatrix();
    blocks.forEach((b,i)=>{const u=b.userData;if(!u.fx)return;u.k+=((i===sel?1:0)-u.k)*s;u.fx.zoom(cam.zoom);u.fx.step(calm?7.3:t,u.k)});
    turn+=(goal-turn)*s;ring.rotation.y=-turn;
    const before=roll;roll+=(rollGoal-roll)*s;ball.rotation.x=0;ball.rotateOnWorldAxis(new THREE.Vector3(0,0,1),-(roll-before)*4.1/BR);carrier.rotation.y=roll;
    let ground=.03;blocks.forEach((b,i)=>{b.position.y+=((i===sel?.36:0)-b.position.y)*s;const u=b.userData;if(roll>=u.a0&&roll<=u.a1)ground=b.position.y+(parts[i].term?H:.16)});
    ball.position.y+=(ground+BR-ball.position.y)*(calm?1:1-Math.exp(-dt*14));r.render(scene,cam)}
  const r=stage(canvas,draw,a=>{const k=Math.max(1,1.28/a);cam.aspect=a;eye.set(0,8.6*k,12.6*k)});
  buttons.forEach((b,i)=>b.onclick=()=>pick(i));
  const ray=new THREE.Raycaster();
  canvas.onpointerdown=e=>{drag={x:e.clientX,g:goal,moved:0};canvas.setPointerCapture(e.pointerId)};
  canvas.onpointermove=e=>{if(!drag)return;const d=e.clientX-drag.x;drag.moved=Math.max(drag.moved,Math.abs(d));goal=drag.g-d*.0065;if(calm)turn=goal};
  canvas.onpointerup=e=>{if(!drag)return;const {moved}=drag;drag=null;
    if(moved<6){const b=canvas.getBoundingClientRect();ray.setFromCamera(new THREE.Vector2((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2),cam);
      const hits=ray.intersectObjects(blocks,true)[0];if(hits){let o=hits.object;while(o&&!blocks.includes(o))o=o.parent;pick(blocks.indexOf(o))}return}
    let near=0,min=9;blocks.forEach((b,i)=>{const u=b.userData,d=Math.max(0,Math.abs(wrap(u.mid-goal))-(u.a1-u.a0)/2);if(d<min){min=d;near=i}});pick(near)};
  canvas.onpointercancel=()=>{if(drag){drag=null;pick(sel)}};
  const start=today===null?0:Math.max(0,blocks.findIndex(b=>today<b.userData.a1));pick(start);turn=goal-(calm?0:1.2);roll=rollGoal;root.classList.add('ready');
}
