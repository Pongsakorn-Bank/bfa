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
  for(let i=0;i<26;i++){const z=-5.1+i*.41,x=((i*37)%10)/10*.6-.3,a=.13+((i*13)%7)*.016;if(z<2.3||z>3.4)put(g,ball,snow,x,0,z,a,a*.42,a)}
  for(const [x,z,h] of[[.2,-4.4,1.3],[-.22,-3.1,1],[.22,-1.7,1.15],[-.2,-.9,.8],[.24,1.1,.9],[-.2,4.4,.7]]){put(g,new THREE.CylinderGeometry(.035,.045,.16,8),paint('#6b4630'),x,.08,z);for(let i=0;i<3;i++){const w=h*(.27-.065*i),y=.18+h*(.17+.24*i);put(g,cone,pine,x,y,z,w,h*.36,w);put(g,cone,snow,x,y+h*.1,z,w*.62,h*.19,w*.62)}}
  // snowman with a BFA blue scarf
  const m=new THREE.Group();put(m,ball,snow,0,.17,0,.2);put(m,ball,snow,0,.43,0,.145);put(m,ball,snow,0,.645,0,.108);
  put(m,new THREE.TorusGeometry(.105,.03,10,24),paint('#1623e6'),0,.55,0).rotation.x=Math.PI/2;put(m,new THREE.BoxGeometry(.055,.17,.03),paint('#1623e6'),.06,.46,.135).rotation.z=.15;
  for(const x of[-.038,.038])put(m,ball,coal,x,.675,.097,.014);for(const y of[.4,.47])put(m,ball,coal,0,y,.143,.013);
  const nose=put(m,cone,paint('#f08a24'),0,.645,.15,.02,.11,.02);nose.rotation.x=Math.PI/2;
  m.position.set(-.08,.02,1.75);m.rotation.y=.2;m.scale.setScalar(1.45);g.add(m);
  const n=620,f=drops(n,.17,'#ffffff'),s=seeds(n),TOP=2.5;g.add(f.m);
  return {g,zoom:f.zoom,step(t,k){for(let i=0;i<n;i++){const [a,b,c,d]=s[i],y=TOP*(1-((t*(.13+.09*d)+c)%1)),wide=1+k*1.6;f.set(i,(a-.5)*wide+Math.sin(t*.9+d*20)*.07,y,-5.4+b*10.8+Math.cos(t*.7+a*20)*.06)}
    f.m.geometry.setDrawRange(0,Math.round(n*(.4+.6*k)));f.done();m.rotation.z=Math.sin(t*2.2)*.05*k}};
}
function songkran(){
  const g=new THREE.Group(),Z=.9,silver=paint('#dfe6f2',.22,{metalness:.55}),water=paint('#4fc8f7',.12);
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

/* ---- The season as a football pitch: time runs from goal to goal, one mowing stripe for each week ---- */
export function season(root,parts){
  const canvas=root.querySelector('canvas'),buttons=[...root.querySelectorAll('[data-part]')],DAY=864e5,day=s=>Date.parse(s+'T00:00:00Z')/DAY;
  const L=18,W=11.2,H=.34,first=day(parts[0].from),days=day(parts.at(-1).to)+1-first,at=d=>(d-first)/days*L-L/2,LANE=2.85;
  const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(30,1,.1,200);
  const spans=parts.map(p=>[at(day(p.from)),at(day(p.to)+1)]);
  // the whole pitch is painted once, then each part takes its own piece of it
  const S=170,top=canvasTex(L*S,W*S,(g,w,h)=>{
    parts.forEach((p,i)=>{const [a,b]=spans[i].map(x=>(x+L/2)*S);if(p.term)for(let k=0;k<p.weeks;k++){g.fillStyle=k%2?'#2f9e4f':'#23843f';g.fillRect(a+(b-a)*k/p.weeks,0,(b-a)/p.weeks+1,h)}else{g.fillStyle=p.color;g.fillRect(a,0,b-a,h)}});
    const m=.3*S,box=(x,d,q)=>g.strokeRect(x,h/2-q/2,d,q),PW=w-2*m,k=PW/105;g.strokeStyle='#fff';g.lineWidth=.06*S;g.strokeRect(m,m,PW,h-2*m);
    g.beginPath();g.moveTo(w/2,m);g.lineTo(w/2,h-m);g.stroke();g.beginPath();g.arc(w/2,h/2,9.15*k,0,7);g.stroke();
    box(m,16.5*k,40.3*k*.92);box(w-m-16.5*k,16.5*k,40.3*k*.92);box(m,5.5*k,18.3*k);box(w-m-5.5*k,5.5*k,18.3*k);
    g.fillStyle='#fff';for(const x of[w/2,m+11*k,w-m-11*k]){g.beginPath();g.arc(x,h/2,.07*S,0,7);g.fill()}
    g.textAlign='center';g.textBaseline='middle';g.font=`600 ${.84*S}px "Ysabeau Office",Optima,sans-serif`;parts.forEach((p,i)=>{if(p.term)g.fillText('TERM '+p.term,(spans[i][0]+spans[i][1]+L)/2*S,(W/2+4.42)*S)})});
  const base=new THREE.Mesh(new THREE.BoxGeometry(L+1.6,.1,W+1.4),paint('#101d6b',.95));base.position.y=-.06;scene.add(base);
  const grass=new THREE.MeshStandardMaterial({map:top,roughness:.9});
  const blocks=parts.map((p,i)=>{const g=new THREE.Group(),[a,b]=spans[i],w=b-a-.05,mid=(a+b)/2,geo=new THREE.BoxGeometry(w,H,W),uv=geo.attributes.uv,q=geo.attributes.position;
    for(let k=8;k<12;k++)uv.setXY(k,(q.getX(k)+mid+L/2)/L,1-(q.getZ(k)+W/2)/W);
    const side=paint(p.term?'#1f7a3a':p.color,.9),m=new THREE.Mesh(geo,[side,side,grass,side,side,side]);m.position.y=H/2;g.add(m);g.position.x=mid;g.userData={a,b,mid,k:0};
    if(!p.term){const fx=p.play==='snow'?winter():songkran();fx.g.position.y=H;g.add(fx.g);g.userData.fx=fx}
    scene.add(g);return g});
  // goals
  for(const [i,d] of[[0,-1],[parts.length-1,1]]){const g=new THREE.Group(),white=paint('#ffffff',.4),GW=1.9,GH=.95,GD=.6,bar=(x0,y0,z0,x1,y1,z1,q)=>{const v=new THREE.Vector3(x1-x0,y1-y0,z1-z0),m=new THREE.Mesh(new THREE.CylinderGeometry(q,q,v.length(),10),white);m.position.set((x0+x1)/2,(y0+y1)/2,(z0+z1)/2);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());g.add(m)};
    for(const z of[-GW/2,GW/2]){bar(0,0,z,0,GH,z,.045);bar(0,GH,z,d*GD*.5,GH,z,.02);bar(d*GD*.5,GH,z,d*GD,0,z,.02)}bar(0,GH,-GW/2,0,GH,GW/2,.045);
    const n=[],seg=(...p)=>n.push(...p),N=12;for(let k=0;k<=N;k++){const z=-GW/2+GW*k/N;seg(0,GH,z,d*GD*.5,GH,z,d*GD*.5,GH,z,d*GD,0,z)}for(let k=0;k<=6;k++){const y=GH*k/6,x=d*GD*(1-.5*k/6);seg(x,y,-GW/2,x,y,GW/2);for(const z of[-GW/2,GW/2])seg(0,y,z,x,y,z)}
    const net=new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(n,3)),new THREE.LineBasicMaterial({color:'#dfe6ff',transparent:true,opacity:.55}));net.raycast=()=>{};g.add(net);
    const u=blocks[i].userData;g.position.set((d<0?u.a+.3:u.b-.3)-u.mid,H,0);blocks[i].add(g)}
  // today: a red pennant on the far touchline. The ball marks the part you are reading about.
  const now=(Date.now()/DAY)+7/24,today=now>=first&&now<=first+days?at(now):null; // Bangkok time
  const holds=x=>Math.max(0,blocks.findIndex(b=>x<b.userData.b));
  if(today!==null){const f=new THREE.Group(),b=blocks[holds(today)],t=new THREE.Shape([[0,0],[.95,-.3],[0,-.6]].map(p=>new THREE.Vector2(...p)));put(f,new THREE.CylinderGeometry(.04,.04,2.1,12),paint('#ffffff'),0,1.05,0);const k=new THREE.Mesh(new THREE.ShapeGeometry(t),new THREE.MeshBasicMaterial({color:'#e0141f',side:2}));k.position.y=2.1;f.add(k);f.position.set(today-b.userData.mid,H,-W/2+.12);b.add(f)}
  const BR=.32,ball=new THREE.Mesh(new THREE.SphereGeometry(BR,36,24),new THREE.MeshStandardMaterial({roughness:.45,map:football([22,35,230],[255,255,255],[120,130,190])}));scene.add(ball);
  const sun=new THREE.DirectionalLight('#ffffff',2.5);sun.position.set(-5,10,7);scene.add(sun,new THREE.HemisphereLight('#dfe6ff','#1a2570',1.9));

  let sel=0,whole=true,ratio=1,yaw=0,yawTo=0,drag=null,x=0;const eye=new THREE.Vector3(),look=new THREE.Vector3(0,0,.4),lookTo=new THREE.Vector3();let dist=0;
  const rest=u=>u.b-u.a<1.2?u.mid:u.a+.75,all=root.querySelector('[data-all]');
  const show=(i,w=false)=>{sel=i;whole=w;yawTo=0;buttons.forEach((b,j)=>b.setAttribute('aria-pressed',j===i));all.style.visibility=w?'hidden':''};
  function draw(dt,t){const ease=v=>calm?1:1-Math.exp(-dt*v),s=ease(3.6),u=blocks[sel].userData,small=!parts[sel].term;
    const far=Math.max(10.4/(.268*ratio)+4.2,21);
    lookTo.set(whole?0:small?u.mid:u.mid*.93,whole?0:small?.75:.2,whole?.35:small?1.75:1);const want=whole?far:small?Math.max(12.5,8.5/ratio+4):Math.max(far*.6,(u.b-u.a)*1.15/(.268*ratio)+4.5);
    look.lerp(lookTo,s);dist+=(want-dist)*s;yaw+=(yawTo-yaw)*ease(8);const tilt=.66;eye.set(Math.sin(yaw)*Math.cos(tilt),Math.sin(tilt),Math.cos(yaw)*Math.cos(tilt)).multiplyScalar(dist).add(look);cam.position.copy(eye);cam.lookAt(look);
    const was=x;x+=(rest(u)-x)*s;ball.rotateOnWorldAxis(new THREE.Vector3(0,0,1),-(x-was)/BR);let ground=H;
    blocks.forEach((b,i)=>{const v=b.userData;b.position.y+=((i===sel&&!whole?.4:0)-b.position.y)*s;if(x>=v.a&&x<v.b)ground=b.position.y+H;if(v.fx){v.k+=((i===sel&&!whole?1:0)-v.k)*s;v.fx.zoom(2.1);v.fx.step(calm?7.3:t,v.k)}});
    ball.position.set(x,ball.position.y+(ground+BR-ball.position.y)*ease(14),LANE);r.render(scene,cam)}
  const r=stage(canvas,draw,a=>{ratio=a;cam.aspect=a;cam.updateProjectionMatrix()});
  buttons.forEach((b,i)=>b.onclick=()=>show(i,i===sel&&!whole));all.onclick=()=>show(sel,true);
  const ray=new THREE.Raycaster();
  canvas.onpointerdown=e=>{drag={x:e.clientX,yaw:yawTo,moved:0};canvas.setPointerCapture(e.pointerId)};
  canvas.onpointermove=e=>{if(!drag)return;const d=e.clientX-drag.x;drag.moved=Math.max(drag.moved,Math.abs(d));yawTo=clamp(drag.yaw-d*.005,-1.1,1.1)};
  canvas.onpointerup=e=>{if(!drag)return;const {moved}=drag;drag=null;if(moved>5)return;
    const b=canvas.getBoundingClientRect();ray.setFromCamera(new THREE.Vector2((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2),cam);
    let o=ray.intersectObjects(blocks,true)[0]?.object;while(o&&!blocks.includes(o))o=o.parent;if(o){const i=blocks.indexOf(o);show(i,i===sel&&!whole)}};
  canvas.onpointercancel=()=>{drag=null};
  show(today===null?0:holds(today),true);x=rest(blocks[sel].userData);ball.position.y=H+BR;dist=Math.max(10.4/(.268*ratio)+4.2,21);root.classList.add('ready');
}
