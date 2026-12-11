import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.185.0/build/three.module.js";
(() => {
  const canvas=document.getElementById("universeCanvas"),desktop=document.getElementById("desktop");
  if(!canvas||!desktop)return;
  const projects=(window.PORTFOLIO_PROJECTS||[]).filter(p=>p&&p.real).slice(0,12);
  const colors=[0x9b7cff,0x39d8cf,0xff82c8,0x64a8ff,0xffc857,0xff759b,0x9c8cff,0x45dfb2,0xd58cff,0x8cc8ff,0xffa36c,0x66d6f2];
  let renderer,scene,camera,universe,stars,clock=new THREE.Clock(),raf=0,drag=false,lastX=0,lastY=0,downX=0,downY=0,zoom=1;
  const planets=[],pickables=[],ray=new THREE.Raycaster(),pointer=new THREE.Vector2(),reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function glowMap(){
    const c=document.createElement("canvas");c.width=c.height=256;const x=c.getContext("2d"),g=x.createRadialGradient(128,128,1,128,128,126);
    g.addColorStop(0,"rgba(255,255,255,1)");g.addColorStop(.12,"rgba(255,224,158,.8)");g.addColorStop(.34,"rgba(157,105,255,.25)");g.addColorStop(1,"rgba(100,60,255,0)");
    x.fillStyle=g;x.fillRect(0,0,256,256);return new THREE.CanvasTexture(c);
  }
  function planetMap(color,i){
    const c=document.createElement("canvas");c.width=512;c.height=256;const x=c.getContext("2d"),h=new THREE.Color(color).getHSL({}).h*360;
    const g=x.createLinearGradient(0,0,0,256);g.addColorStop(0,"hsl("+h+",82%,76%)");g.addColorStop(.5,"hsl("+h+",65%,43%)");g.addColorStop(1,"hsl("+(h+24)+",68%,13%)");x.fillStyle=g;x.fillRect(0,0,512,256);
    for(let n=0;n<42;n++){x.globalAlpha=.08+(n%4)*.025;x.fillStyle=n%2?"#fff":"#07051b";x.beginPath();x.ellipse(256,(n*37+i*17)%256,180+(n%6)*34,3+(n%7)*3,(n%3)*.1,0,Math.PI*2);x.fill();}
    x.globalAlpha=1;const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
  }
  function label(text,color,size=26){
    const c=document.createElement("canvas");c.width=512;c.height=80;const x=c.getContext("2d");
    x.font="700 "+size+"px Inter,system-ui";x.textAlign="center";x.fillStyle="#"+new THREE.Color(color).getHexString();x.shadowColor="#b9a0ff";x.shadowBlur=18;x.fillText(text.toUpperCase().slice(0,28),256,49);
    const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false}));s.scale.set(3.1,.48,1);return s;
  }
  function addStars(){
    const count=5200,pos=new Float32Array(count*3),cols=new Float32Array(count*3);
    const palette=[new THREE.Color(0xffffff),new THREE.Color(0x9f8cff),new THREE.Color(0x79e9ff),new THREE.Color(0xffb8dc),new THREE.Color(0xffd58c)];
    for(let i=0;i<count;i++){const r=30+Math.random()*105,a=Math.random()*Math.PI*2,b=Math.acos(2*Math.random()-1);pos.set([r*Math.sin(b)*Math.cos(a),r*Math.cos(b),r*Math.sin(b)*Math.sin(a)],i*3);const col=palette[Math.floor(Math.random()*palette.length)];cols.set([col.r,col.g,col.b],i*3);}
    const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.BufferAttribute(pos,3));geo.setAttribute("color",new THREE.BufferAttribute(cols,3));
    stars=new THREE.Points(geo,new THREE.PointsMaterial({size:.16,vertexColors:true,transparent:true,opacity:.9,sizeAttenuation:true}));scene.add(stars);
  }
  function addGalaxy(parent,position,scale,tint,seed){
    const group=new THREE.Group();group.position.copy(position);group.scale.setScalar(scale);parent.add(group);
    const count=1700,pos=new Float32Array(count*3),col=new Float32Array(count*3),base=new THREE.Color(tint),warm=new THREE.Color(0xffd6fa);
    for(let i=0;i<count;i++){const arm=i%4,rad=Math.pow(Math.random(),.62)*8,angle=arm*Math.PI/2+rad*.42+(Math.random()-.5)*.55;pos[i*3]=Math.cos(angle)*rad;pos[i*3+1]=(Math.random()-.5)*.32*(1+rad*.12);pos[i*3+2]=Math.sin(angle)*rad;const c=base.clone().lerp(warm,Math.random()*.42);const fade=1-rad/10;col.set([c.r*fade,c.g*fade,c.b*fade],i*3);}
    const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.BufferAttribute(pos,3));geo.setAttribute("color",new THREE.BufferAttribute(col,3));
    group.add(new THREE.Points(geo,new THREE.PointsMaterial({size:.085,vertexColors:true,transparent:true,opacity:.76,depthWrite:false})));
    const core=new THREE.Sprite(new THREE.SpriteMaterial({map:glowMap,color:tint,transparent:true,opacity:.38,depthWrite:false,blending:THREE.AdditiveBlending}));core.scale.set(13,8,1);group.add(core);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(7.7,.012,4,160),new THREE.MeshBasicMaterial({color:tint,transparent:true,opacity:.2}));ring.rotation.x=Math.PI/2.3;group.add(ring);
    group.userData.spin=(seed%2?1:-1)*.00012;return group;
  }
  function addBlackHole(parent,pos,name,color){
    const g=new THREE.Group();g.position.copy(pos);parent.add(g);
    const hole=new THREE.Mesh(new THREE.SphereGeometry(.72,64,64),new THREE.MeshBasicMaterial({color:0x010106}));g.add(hole);
    const diskMat=new THREE.MeshStandardMaterial({color:color,emissive:color,emissiveIntensity:2.1,metalness:.75,roughness:.2,side:THREE.DoubleSide});
    for(let i=0;i<3;i++){const disk=new THREE.Mesh(new THREE.TorusGeometry(1.02+i*.2,.07-i*.012,12,128),diskMat.clone());disk.rotation.set(.92+i*.13,.22+i*.27,.2);g.add(disk);}
    const lens=new THREE.Mesh(new THREE.TorusGeometry(.83,.12,16,128),new THREE.MeshBasicMaterial({color:0xffe0b1,transparent:true,opacity:.82}));lens.rotation.set(1.22,.1,.05);g.add(lens);
    const aura=new THREE.Sprite(new THREE.SpriteMaterial({map:glowMap,color:color,transparent:true,opacity:.82,depthWrite:false,blending:THREE.AdditiveBlending}));aura.scale.set(6.5,6.5,1);g.add(aura);
    const tag=label(name+"  /  AI",color,22);tag.position.y=1.8;g.add(tag);
    const providers=label("GPT  ·  CLAUDE  ·  GEMINI",0xe8d9ff,17);providers.position.y=-1.65;providers.scale.set(3.5,.4,1);g.add(providers);
    return g;
  }
  function init(){
    renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:"high-performance"});
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.6));renderer.setSize(desktop.clientWidth,desktop.clientHeight,false);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;
    scene=new THREE.Scene();scene.fog=new THREE.FogExp2(0x070510,.0024);
    camera=new THREE.PerspectiveCamera(48,desktop.clientWidth/desktop.clientHeight,.1,260);camera.position.set(0,15,34);camera.lookAt(0,0,0);
    universe=new THREE.Group();universe.rotation.x=-.12;scene.add(universe);
    scene.add(new THREE.AmbientLight(0x9185c9,1.2));
    const sunLight=new THREE.PointLight(0xffc65b,520,110,1.45);sunLight.position.set(0,0,0);scene.add(sunLight);
    const blue=new THREE.PointLight(0x4e8dff,100,80,1.7);blue.position.set(-18,12,12);scene.add(blue);
    const pink=new THREE.PointLight(0xff66c8,95,80,1.7);pink.position.set(15,-7,-13);scene.add(pink);
    addStars();
    const glow=glowMap();
    const sunGroup=new THREE.Group();universe.add(sunGroup);
    const sun=new THREE.Mesh(new THREE.SphereGeometry(1.75,72,72),new THREE.MeshStandardMaterial({color:0xffdf83,emissive:0xffa51f,emissiveIntensity:2.25,roughness:.24,metalness:.05}));sunGroup.add(sun);
    const corona=new THREE.Mesh(new THREE.SphereGeometry(2.08,48,48),new THREE.MeshBasicMaterial({color:0xffb52e,transparent:true,opacity:.13,side:THREE.BackSide}));sunGroup.add(corona);
    const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:0xffc45b,transparent:true,opacity:.95,depthWrite:false,blending:THREE.AdditiveBlending}));halo.scale.set(10,10,1);sunGroup.add(halo);
    for(let i=0;i<4;i++){const ring=new THREE.Mesh(new THREE.TorusGeometry(2.25+i*.15,.018,8,180),new THREE.MeshBasicMaterial({color:i%2?0xffdf9a:0xffa82e,transparent:true,opacity:.5-i*.07}));ring.rotation.set(.75+i*.25,.4+i*.3,.2);sunGroup.add(ring);}
    // Three distant spiral galaxies give the desktop real depth; the entire field remains draggable.
    const galaxies=[
      addGalaxy(universe,new THREE.Vector3(-18,8,-22),.95,0x9a70ff,1),
      addGalaxy(universe,new THREE.Vector3(22,-7,-27),.72,0x42cce5,2),
      addGalaxy(universe,new THREE.Vector3(-24,-12,16),.62,0xff78c6,3),
      addGalaxy(universe,new THREE.Vector3(17,13,20),.48,0xffc36a,4)
    ];
    // Project planets orbit the yellow sun. Every planet is a selectable project.
    projects.forEach((p,i)=>{
      const radius=4.6+i*1.38,angle=i*Math.PI*2/Math.max(projects.length,1)+.35,color=colors[i%colors.length],size=.43+(i%4)*.11;
      const orbit=new THREE.Mesh(new THREE.TorusGeometry(radius,.009,4,240),new THREE.MeshBasicMaterial({color:i%2?0x5eead4:0xb9a4ff,transparent:true,opacity:.24}));orbit.rotation.x=Math.PI/2;universe.add(orbit);
      const g=new THREE.Group();universe.add(g);
      const sphere=new THREE.Mesh(new THREE.SphereGeometry(size,48,48),new THREE.MeshStandardMaterial({map:planetMap(color,i),roughness:.58,metalness:.12,emissive:color,emissiveIntensity:.12}));sphere.userData.project=p;g.add(sphere);pickables.push(sphere);
      const atmo=new THREE.Mesh(new THREE.SphereGeometry(size*1.2,36,36),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.17,side:THREE.BackSide,blending:THREE.AdditiveBlending}));g.add(atmo);
      const aura=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color,transparent:true,opacity:.7,depthWrite:false,blending:THREE.AdditiveBlending}));aura.scale.set(size*5,size*5,1);g.add(aura);
      if(i%3===0||i%4===1){const r=new THREE.Mesh(new THREE.TorusGeometry(size*1.65,.025,8,100),new THREE.MeshStandardMaterial({color:0xe6d8ff,metalness:.75,roughness:.25,transparent:true,opacity:.85}));r.rotation.set(1.1,.25,.1);g.add(r);}
      const text=label(p.name,color,22);text.position.y=size+.55;g.add(text);
      planets.push({g,radius,angle,speed:.055+(i%4)*.009,size});
    });
    addBlackHole(universe,new THREE.Vector3(13,1,-4),"AI CORE",0x9b7cff);
    addBlackHole(universe,new THREE.Vector3(-13,-5,8),"AI LAB",0x42d9e6);
  }
  function resize(){if(!renderer)return;const w=Math.max(1,desktop.clientWidth),h=Math.max(1,desktop.clientHeight);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);}
  function pick(e){const r=canvas.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height*2-1));ray.setFromCamera(pointer,camera);const hits=ray.intersectObjects(pickables);if(hits.length){const p=hits[0].object.userData.project;if(p&&typeof window.ideOpenFile==="function"){window.ideOpenFile(p.id);}}}
  function animate(){raf=requestAnimationFrame(animate);const t=clock.getElapsedTime();if(!reduced){planets.forEach((o,i)=>{const a=o.angle+t*o.speed;o.g.position.set(Math.cos(a)*o.radius,Math.sin(a*.55)*.3,Math.sin(a)*o.radius);o.g.children[0].rotation.y+=.003;});universe.children.forEach(o=>{if(o.userData.spin)o.rotation.y+=o.userData.spin;});stars.rotation.y+=.000025;}renderer.render(scene,camera);}
  try{init();const ro=new ResizeObserver(resize);ro.observe(desktop);animate();}catch(e){console.error("3D desktop universe failed:",e);}
  canvas.addEventListener("pointerdown",e=>{drag=true;lastX=e.clientX;lastY=e.clientY;downX=e.clientX;downY=e.clientY;canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener("pointermove",e=>{if(!drag)return;const dx=e.clientX-lastX,dy=e.clientY-lastY;universe.rotation.y+=dx*.003;universe.rotation.x=clamp(universe.rotation.x+dy*.0018,-.48,.38);lastX=e.clientX;lastY=e.clientY;});
  canvas.addEventListener("pointerup",e=>{if(!drag)return;drag=false;if(Math.hypot(e.clientX-downX,e.clientY-downY)<5)pick(e);});
  canvas.addEventListener("pointercancel",()=>drag=false);
  canvas.addEventListener("wheel",e=>{e.preventDefault();zoom=clamp(zoom+Math.sign(e.deltaY)*.045,.72,1.55);camera.position.set(0,15/zoom,34/zoom);camera.lookAt(0,0,0);},{passive:false});
})();