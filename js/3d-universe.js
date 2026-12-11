import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.185.0/build/three.module.js";

(() => {
  const $ = id => document.getElementById(id);
  const launch=$("universeLaunch"), stage=$("universeExperience"), canvas=$("universeCanvas");
  const close=$("universeClose"), list=$("universeProjectList"), title=$("universeProjectTitle");
  const desc=$("universeProjectDescription"), tech=$("universeProjectTech"), open=$("universeOpenProject"), hint=$("universeHint");
  if(!launch||!stage||!canvas)return;

  const projects=(window.PORTFOLIO_PROJECTS||[]).filter(p=>p&&p.real).slice(0,12);
  const palette=[0xa78bfa,0x5eead4,0xf0abfc,0x60a5fa,0xfbbf24,0xfb7185,0x818cf8,0x2dd4bf,0xc084fc,0x93c5fd,0xe879f9,0x34d399];
  const planets=[],pickables=[],ray=new THREE.Raycaster(),pointer=new THREE.Vector2();
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  let renderer,scene,camera,system,starField,nebula,active=false,raf=0,drag=false,moved=false,lastX=0,lastY=0;
  let distance=27,selected=-1,resizeObserver,clock;

  function makePlanetTexture(base,index){
    const c=document.createElement("canvas");c.width=512;c.height=256;
    const ctx=c.getContext("2d"),h=new THREE.Color(base).getHSL({}).h*360;
    const g=ctx.createLinearGradient(0,0,0,256);g.addColorStop(0,"hsl("+h+",75%,72%)");g.addColorStop(.48,"hsl("+h+",58%,42%)");g.addColorStop(1,"hsl("+(h+35)+",65%,18%)");ctx.fillStyle=g;ctx.fillRect(0,0,512,256);
    for(let i=0;i<34;i++){const y=(i*37+index*19)%256;ctx.globalAlpha=.08+(i%4)*.035;ctx.fillStyle=i%2?"#ffffff":"#100b27";ctx.beginPath();ctx.ellipse(256,y,210+(i%5)*38,4+(i%7)*3,(i%3)*.12,0,Math.PI*2);ctx.fill();}
    for(let i=0;i<70;i++){const x=(i*83+index*47)%512,y=(i*53+index*29)%256;ctx.globalAlpha=.08;ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(x,y,1+(i%4),0,Math.PI*2);ctx.fill();}
    ctx.globalAlpha=1;const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=THREE.RepeatWrapping;return tex;
  }
  function glowTexture(){
    const c=document.createElement("canvas");c.width=c.height=256;const x=c.getContext("2d");
    const g=x.createRadialGradient(128,128,2,128,128,126);g.addColorStop(0,"rgba(255,255,255,1)");g.addColorStop(.12,"rgba(210,180,255,.7)");g.addColorStop(.38,"rgba(139,92,246,.22)");g.addColorStop(1,"rgba(139,92,246,0)");
    x.fillStyle=g;x.fillRect(0,0,256,256);return new THREE.CanvasTexture(c);
  }
  function makeLabel(text,color){
    const c=document.createElement("canvas");c.width=512;c.height=96;const x=c.getContext("2d");
    x.font="600 34px Inter,system-ui,sans-serif";x.textAlign="center";x.fillStyle="#"+new THREE.Color(color).getHexString();x.shadowColor="#a78bfa";x.shadowBlur=18;x.fillText(text.toUpperCase().slice(0,25),256,56);
    const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false}));
    s.scale.set(3.2,.6,1);return s;
  }
  function panel(p,i){
    selected=i;
    title.textContent=p?p.name:"The project constellation";
    desc.textContent=p?(p.tagline||p.description||"Explore this project in the portfolio."):"Select a world to discover the products, platforms and systems behind it.";
    tech.textContent=p?(p.tech||[]).slice(0,5).join(" · "):"SAIF UL REHMAN  /  ENGINEERING WORLDS";
    open.hidden=!p;if(p)open.dataset.projectId=p.id;
    [...list.children].forEach((b,n)=>b.classList.toggle("is-active",n===i));
    planets.forEach((o,n)=>{o.ring.material.opacity=n===i?.95:.35;o.ring.scale.setScalar(n===i?1.35:1);});
    if(p)hint.textContent="WORLD "+String(i+1).padStart(2,"0")+" / "+String(projects.length).padStart(2,"0")+"  ·  Drag to explore";
    else hint.textContent="DRAG TO ROTATE  ·  SCROLL TO TRAVEL  ·  SELECT A PLANET";
  }
  function addStars(){
    const count=2600,positions=new Float32Array(count*3),sizes=new Float32Array(count);
    for(let i=0;i<count;i++){const r=32+Math.random()*95,a=Math.random()*Math.PI*2,b=Math.acos(2*Math.random()-1);positions[i*3]=r*Math.sin(b)*Math.cos(a);positions[i*3+1]=r*Math.cos(b);positions[i*3+2]=r*Math.sin(b)*Math.sin(a);sizes[i]=.4+Math.random()*1.5;}
    const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.BufferAttribute(positions,3));geo.setAttribute("aSize",new THREE.BufferAttribute(sizes,1));
    starField=new THREE.Points(geo,new THREE.PointsMaterial({color:0xd9ccff,size:.105,transparent:true,opacity:.9,sizeAttenuation:true}));scene.add(starField);
  }
  function addOrbit(radius,index){
    const geo=new THREE.TorusGeometry(radius,.012,5,240);
    const mat=new THREE.MeshBasicMaterial({color:index%2?0x67e8f9:0xbba5ff,transparent:true,opacity:.28});
    const line=new THREE.Mesh(geo,mat);line.rotation.x=Math.PI/2;line.rotation.z=(index%3)*.025;system.add(line);
    const dash=new THREE.Mesh(new THREE.TorusGeometry(radius,.026,5,240,Math.PI*.18),new THREE.MeshBasicMaterial({color:index%2?0x67e8f9:0xd8b4fe,transparent:true,opacity:.55}));
    dash.rotation.x=Math.PI/2;dash.rotation.z=line.rotation.z;dash.rotation.y=index*.7;system.add(dash);
  }
  function init(){
    try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:"high-performance"});}
    catch(e){hint.textContent="WebGL is unavailable in this browser. Use the project shortcuts below.";return false;}
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.75));renderer.setSize(stage.clientWidth,stage.clientHeight,false);
    renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.28;
    scene=new THREE.Scene();scene.background=new THREE.Color(0x070511);scene.fog=new THREE.FogExp2(0x090619,.0032);
    camera=new THREE.PerspectiveCamera(42,1,.1,260);camera.position.set(0,13,distance);camera.lookAt(0,0,0);
    system=new THREE.Group();system.rotation.x=-.16;scene.add(system);
    scene.add(new THREE.AmbientLight(0x7770b4,1.35));
    const coreLight=new THREE.PointLight(0xb99aff,260,100,1.45);coreLight.position.set(0,1,0);scene.add(coreLight);
    const cyanLight=new THREE.PointLight(0x36d9f2,90,65,1.7);cyanLight.position.set(-13,7,9);scene.add(cyanLight);
    const pinkLight=new THREE.PointLight(0xff75d1,75,65,1.7);pinkLight.position.set(13,-3,-8);scene.add(pinkLight);
    addStars();
    const glow=glowTexture();
    const cloud=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:0x693bd1,transparent:true,opacity:.22,depthWrite:false,blending:THREE.AdditiveBlending}));
    cloud.position.set(-11,4,-18);cloud.scale.set(33,22,1);scene.add(cloud);nebula=cloud;
    const cloud2=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:0x087f9b,transparent:true,opacity:.14,depthWrite:false,blending:THREE.AdditiveBlending}));
    cloud2.position.set(15,-7,-25);cloud2.scale.set(35,24,1);scene.add(cloud2);
    const core=new THREE.Group();system.add(core);
    const sun=new THREE.Mesh(new THREE.SphereGeometry(1.52,64,64),new THREE.MeshStandardMaterial({color:0xf3eaff,emissive:0x9b5cff,emissiveIntensity:2.3,roughness:.2,metalness:.12}));core.add(sun);
    const corona=new THREE.Mesh(new THREE.SphereGeometry(1.9,48,48),new THREE.MeshBasicMaterial({color:0x9c72ff,transparent:true,opacity:.12,side:THREE.BackSide}));core.add(corona);
    const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:0xa985ff,transparent:true,opacity:.85,depthWrite:false,blending:THREE.AdditiveBlending}));halo.scale.set(8.5,8.5,1);core.add(halo);
    for(let k=0;k<3;k++){const r=new THREE.Mesh(new THREE.TorusGeometry(2.05+k*.18,.018,8,160),new THREE.MeshBasicMaterial({color:k===1?0x55e5ef:0xc5a5ff,transparent:true,opacity:.58-k*.12}));r.rotation.set(.8+k*.3,.2+k*.5,.1);core.add(r);}
    const dustGeo=new THREE.BufferGeometry(),dustCount=850,dustPos=new Float32Array(dustCount*3);
    for(let i=0;i<dustCount;i++){const a=Math.random()*Math.PI*2,r=2.5+Math.random()*21;dustPos[i*3]=Math.cos(a)*r;dustPos[i*3+1]=(Math.random()-.5)*.32;dustPos[i*3+2]=Math.sin(a)*r;}
    dustGeo.setAttribute("position",new THREE.BufferAttribute(dustPos,3));system.add(new THREE.Points(dustGeo,new THREE.PointsMaterial({color:0xcab8ff,size:.045,transparent:true,opacity:.62})));
    projects.forEach((p,i)=>{
      const radius=4.5+i*1.34,angle=i*Math.PI*2/Math.max(projects.length,1)+.35;
      addOrbit(radius,i);
      const color=palette[i%palette.length],size=.48+(i%4)*.105;
      const group=new THREE.Group();system.add(group);
      const mesh=new THREE.Mesh(new THREE.SphereGeometry(size,48,48),new THREE.MeshStandardMaterial({map:makePlanetTexture(color,i),color:0xffffff,roughness:.58,metalness:.12,emissive:color,emissiveIntensity:.08}));
      mesh.userData.project=p;group.add(mesh);pickables.push(mesh);
      const atmosphere=new THREE.Mesh(new THREE.SphereGeometry(size*1.13,40,40),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.13,side:THREE.BackSide,blending:THREE.AdditiveBlending}));group.add(atmosphere);
      const aura=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color,transparent:true,opacity:.6,depthWrite:false,blending:THREE.AdditiveBlending}));aura.scale.set(size*5.8,size*5.8,1);group.add(aura);
      let ring=null;if(i%3===1||i%5===0){ring=new THREE.Mesh(new THREE.TorusGeometry(size*1.65,.035,8,96),new THREE.MeshStandardMaterial({color:0xd8c8ff,metalness:.7,roughness:.28,transparent:true,opacity:.82}));ring.rotation.set(1.15,.3,.2);group.add(ring);}
      const label=makeLabel(p.name,color);label.position.y=size+ .65;group.add(label);
      const moon=new THREE.Mesh(new THREE.SphereGeometry(size*.18,18,18),new THREE.MeshStandardMaterial({color:0xd9d2ff,emissive:color,emissiveIntensity:.2}));moon.position.set(size*1.9,size*.45,0);group.add(moon);
      const selectRing=new THREE.Mesh(new THREE.TorusGeometry(size*1.45,.018,6,80),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.35}));selectRing.rotation.x=1.2;group.add(selectRing);
      planets.push({group,mesh,ring:selectRing,radius,angle,speed:.075+(projects.length-i)*.004,tilt:(i%3-1)*.16,moon,baseSize:size});
    });
    projects.forEach((p,i)=>{const b=document.createElement("button");b.type="button";b.className="universe-project-chip";b.textContent=p.name;b.addEventListener("click",()=>panel(p,i));list.appendChild(b);});
    panel(null,-1);return true;
  }
  function resize(){if(!renderer)return;const w=Math.max(stage.clientWidth,1),h=Math.max(stage.clientHeight,1);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);}
  function animate(t){
    if(!active)return;raf=requestAnimationFrame(animate);const time=t*.001;
    if(!reduced){
      system.rotation.y+=.00055;system.rotation.z=Math.sin(time*.12)*.012;
      planets.forEach((o,i)=>{const a=time*o.speed+o.angle;o.group.position.set(Math.cos(a)*o.radius,Math.sin(a*.65)*o.tilt*o.radius,Math.sin(a)*o.radius);o.mesh.rotation.y+=.003+(i%3)*.0007;o.moon.position.set(Math.cos(time*1.2+i)*o.baseSize*1.9,Math.sin(time*1.2+i)*o.baseSize*.7,Math.sin(time*1.2+i)*o.baseSize*1.9);});
      if(starField)starField.rotation.y+=.000035;if(nebula)nebula.material.opacity=.18+Math.sin(time*.35)*.035;
    }else planets.forEach(o=>o.group.position.set(Math.cos(o.angle)*o.radius,0,Math.sin(o.angle)*o.radius));
    renderer.render(scene,camera);
  }
  function show(){stage.hidden=false;active=true;document.body.classList.add("universe-open");if(!renderer){if(!init()){active=false;return;}resizeObserver=new ResizeObserver(resize);resizeObserver.observe(stage);}resize();launch.setAttribute("aria-expanded","true");cancelAnimationFrame(raf);raf=requestAnimationFrame(animate);}
  function hide(){active=false;cancelAnimationFrame(raf);stage.hidden=true;document.body.classList.remove("universe-open");launch.setAttribute("aria-expanded","false");}
  function pick(e){const r=canvas.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height*2-1));ray.setFromCamera(pointer,camera);const hit=ray.intersectObjects(pickables);if(hit.length){const i=projects.findIndex(p=>p.id===hit[0].object.userData.project.id);panel(hit[0].object.userData.project,i);}}
  launch.addEventListener("click",show);close.addEventListener("click",hide);
  open.addEventListener("click",()=>{const id=open.dataset.projectId;hide();if(id&&typeof window.ideOpenFile==="function"){window.osOpenWindow?.();window.ideOpenFile(id);}});
  canvas.addEventListener("pointerdown",e=>{drag=true;moved=false;lastX=e.clientX;lastY=e.clientY;canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener("pointermove",e=>{if(!active)return;if(drag){const dx=e.clientX-lastX,dy=e.clientY-lastY;if(Math.abs(dx)+Math.abs(dy)>2)moved=true;system.rotation.y+=dx*.003;system.rotation.x=THREE.MathUtils.clamp(system.rotation.x+dy*.0015,-.42,.25);lastX=e.clientX;lastY=e.clientY;}else{const r=canvas.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height*2-1));ray.setFromCamera(pointer,camera);const hit=ray.intersectObjects(pickables);canvas.style.cursor=hit.length?"pointer":"grab";}});
  canvas.addEventListener("pointerup",e=>{if(!drag)return;drag=false;canvas.style.cursor="grab";if(!moved)pick(e);});canvas.addEventListener("pointercancel",()=>drag=false);
  canvas.addEventListener("wheel",e=>{e.preventDefault();distance=THREE.MathUtils.clamp(distance+Math.sign(e.deltaY)*1.35,13,46);camera.position.setLength(distance);},{passive:false});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&active)hide();});
})();