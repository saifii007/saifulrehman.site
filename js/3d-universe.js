import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.185.0/build/three.module.js";

(() => {
  const canvas=document.getElementById("universeCanvas");
  const desktop=document.getElementById("desktop");
  if(!canvas||!desktop)return;

  const projects=(window.PORTFOLIO_PROJECTS||[]).filter(p=>p&&p.real).slice(0,12);
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const palette=[0x9c7bff,0x46d9e9,0xff83b8,0x65a7ff,0xffc45d,0x8ce5c5,0xc48cff,0x7cc9ff,0xff9d79,0x9c9cff,0x52dbc1,0xe7a3ff];
  let renderer,scene,camera,world,stars,frame=0;\n  const startedAt=performance.now();
  let dragging=false,moved=false,lastX=0,lastY=0,startX=0,startY=0;
  const cameraBase=new THREE.Vector3(0,13,39);
  let targetCameraDistance=41.1,currentCameraDistance=41.1;
  const orbitPlanets=[],projectMeshes=[],blackHoles=[];
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();

  const rand=(seed)=>{let x=Math.sin(seed*127.1+311.7)*43758.5453;return x-Math.floor(x);};
  function canvasTexture(draw,w=512,h=512){const c=document.createElement("canvas");c.width=w;c.height=h;const ctx=c.getContext("2d");draw(ctx,w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
  const glowTexture=canvasTexture((x,w,h)=>{
    const g=x.createRadialGradient(w/2,h/2,1,w/2,h/2,w*.49);
    g.addColorStop(0,"rgba(255,255,255,1)");g.addColorStop(.08,"rgba(255,239,204,.9)");g.addColorStop(.22,"rgba(255,160,104,.34)");g.addColorStop(.48,"rgba(153,105,255,.12)");g.addColorStop(1,"rgba(60,40,120,0)");
    x.fillStyle=g;x.fillRect(0,0,w,h);
  });
  function sprite(texture,tint=0xffffff,opacity=1){\n    const material=new THREE.SpriteMaterial({map:texture,color:tint,transparent:true,opacity,depthWrite:false,blending:THREE.AdditiveBlending});\n    return new THREE.Sprite(material);\n  }\n  function makeStars(){
    const count=12500,positions=new Float32Array(count*3),colors=new Float32Array(count*3),sizes=new Float32Array(count);
    const tones=[new THREE.Color(0xffffff),new THREE.Color(0x9cbcff),new THREE.Color(0x79e7ff),new THREE.Color(0xffc8df),new THREE.Color(0xffd48a),new THREE.Color(0xb6a0ff)];
    for(let i=0;i<count;i++){
      const radius=34+Math.random()*90,theta=Math.random()*Math.PI*2,phi=Math.acos(2*Math.random()-1);
      positions.set([radius*Math.sin(phi)*Math.cos(theta),radius*Math.cos(phi),radius*Math.sin(phi)*Math.sin(theta)],i*3);
      const c=tones[Math.floor(Math.random()*tones.length)];colors.set([c.r,c.g,c.b],i*3);sizes[i]=.5+Math.random()*1.8;
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.BufferAttribute(positions,3));geo.setAttribute("color",new THREE.BufferAttribute(colors,3));geo.setAttribute("aSize",new THREE.BufferAttribute(sizes,1));
    const mat=new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,vertexColors:true,
      vertexShader:`attribute float aSize; varying vec3 vColor; void main(){vColor=color;vec4 mv=modelViewMatrix*vec4(position,1.0);gl_PointSize=aSize*(240.0/-mv.z);gl_Position=projectionMatrix*mv;}`,
      fragmentShader:`varying vec3 vColor; void main(){float d=length(gl_PointCoord-.5);float a=1.0-smoothstep(.08,.5,d);gl_FragColor=vec4(vColor,a*.9);}`
    });
    stars=new THREE.Points(geo,mat);scene.add(stars);
  }
  function makePlanetTexture(color,index){
    return canvasTexture((ctx,w,h)=>{
      const hue=new THREE.Color(color).getHSL({}).h*360;
      const base=ctx.createLinearGradient(0,0,0,h);base.addColorStop(0,"hsl("+hue+",78%,76%)");base.addColorStop(.45,"hsl("+hue+",62%,44%)");base.addColorStop(1,"hsl("+(hue+18)+",70%,12%)");ctx.fillStyle=base;ctx.fillRect(0,0,w,h);
      for(let n=0;n<70;n++){const y=rand(index*91+n)*h,th=2+rand(n+index*4)*17;ctx.globalAlpha=.05+rand(n+2)*.14;ctx.fillStyle=n%3?"#fff":"#090b20";ctx.beginPath();ctx.ellipse(rand(n+400)*w,y,40+rand(n+3)*190,th,rand(n+5)*.12,0,Math.PI*2);ctx.fill();}
      ctx.globalAlpha=1;
    },512,256);
  }
  function makeSun(){
    const group=new THREE.Group();world.add(group);
    const sun=new THREE.Mesh(new THREE.SphereGeometry(1.8,72,72),new THREE.MeshStandardMaterial({color:0xffd76c,emissive:0xffa51f,emissiveIntensity:2.8,roughness:.28,metalness:0}));group.add(sun);
    const corona=new THREE.Mesh(new THREE.SphereGeometry(2.02,48,48),new THREE.MeshBasicMaterial({color:0xffb52e,transparent:true,opacity:.16,side:THREE.BackSide}));group.add(corona);
    const halo=sprite(glowTexture,0xffbf4b,1);halo.scale.set(12,12,1);group.add(halo);
    for(let i=0;i<5;i++){const flare=new THREE.Mesh(new THREE.TorusGeometry(2.12+i*.16,.012,6,160),new THREE.MeshBasicMaterial({color:i%2?0xffd878:0xffa62b,transparent:true,opacity:.42-i*.05}));flare.rotation.set(.5+i*.31,.24+i*.42,.3);group.add(flare);}
    const light=new THREE.PointLight(0xffc35a,780,125,1.45);group.add(light);
    return group;
  }
  function makeBlackHole(position,name,tint){
    const group=new THREE.Group();group.position.copy(position);world.add(group);
    const disk=new THREE.Mesh(new THREE.RingGeometry(.9,2.5,180),new THREE.ShaderMaterial({
      transparent:true,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending,
      uniforms:{uTime:{value:0},uTint:{value:new THREE.Color(tint)}},
      vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 vUv;uniform float uTime;uniform vec3 uTint;void main(){float r=length(vUv-.5)*2.;float a=atan(vUv.y-.5,vUv.x-.5);float bands=.5+.5*sin(a*18.-uTime*2.5+r*20.);vec3 hot=mix(vec3(1.,.42,.12),uTint,.52);float inner=1.-smoothstep(.18,.42,r);float outer=1.-smoothstep(.68,1.,r);float glow=(.28+.72*bands)*outer*(1.-inner*.6);gl_FragColor=vec4(mix(hot,vec3(1.,.83,.55),bands*.45),glow*.95);}`
    }));disk.rotation.x=-.24;group.add(disk);
    const disk2=new THREE.Mesh(new THREE.RingGeometry(1.1,2.2,160),new THREE.MeshBasicMaterial({color:tint,transparent:true,opacity:.32,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,depthWrite:false}));disk2.rotation.set(.32,.1,.08);group.add(disk2);
    const horizon=new THREE.Mesh(new THREE.SphereGeometry(.82,64,64),new THREE.MeshBasicMaterial({color:0x010105}));group.add(horizon);
    const photon=new THREE.Mesh(new THREE.TorusGeometry(.94,.045,12,160),new THREE.MeshBasicMaterial({color:0xffe3b6,transparent:true,opacity:.92}));photon.rotation.x=Math.PI/2;group.add(photon);
    const halo=sprite(glowTexture,tint,.78);halo.scale.set(7,7,1);group.add(halo);
    const label=sprite(glowTexture,tint,.0);label.visible=false;
    group.userData.isHole=true;blackHoles.push({group,disk,disk2,name});return group;
  }
  function makeSolarSystem(){
    const sun=makeSun();
    const orbitCount=Math.max(projects.length,8);
    projects.forEach((p,i)=>{
      const color=palette[i%palette.length],radius=4.5+i*1.22,size=.34+(i%4)*.095,angle=i*Math.PI*2/orbitCount+.22;
      const orbit=new THREE.Mesh(new THREE.TorusGeometry(radius,.008,4,240),new THREE.MeshBasicMaterial({color:i%2?0x7cdbe9:0xbca8ff,transparent:true,opacity:.28}));orbit.rotation.x=Math.PI/2;world.add(orbit);
      const holder=new THREE.Group();world.add(holder);
      const sphere=new THREE.Mesh(new THREE.SphereGeometry(size,48,48),new THREE.MeshStandardMaterial({map:makePlanetTexture(color,i),roughness:.58,metalness:.08,emissive:color,emissiveIntensity:.16}));
      sphere.userData.project=p;holder.add(sphere);projectMeshes.push(sphere);
      const atmosphere=new THREE.Mesh(new THREE.SphereGeometry(size*1.13,36,36),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.18,side:THREE.BackSide,blending:THREE.AdditiveBlending}));holder.add(atmosphere);
      const aura=sprite(glowTexture,color,.58);aura.scale.set(size*4.6,size*4.6,1);holder.add(aura);
      if(i%3===0||i%4===1){const ring=new THREE.Mesh(new THREE.TorusGeometry(size*1.55,.022,8,100),new THREE.MeshStandardMaterial({color:0xe8ddff,metalness:.8,roughness:.2,transparent:true,opacity:.88}));ring.rotation.set(1.1,.3,.1);holder.add(ring);}
      orbitPlanets.push({holder,radius,angle,speed:.032+(i%4)*.007});
    });
    return sun;
  }
  function addMeteors(){
    const group=new THREE.Group();scene.add(group);
    const geo=new THREE.BufferGeometry();const positions=new Float32Array(6*3);
    const line=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:0xc6d7ff,transparent:true,opacity:.55}));group.add(line);
    return {group,line,positions,next:4+Math.random()*6,life:0,active:false};
  }
  function init(){
    renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:"high-performance"});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));renderer.setSize(desktop.clientWidth,desktop.clientHeight,false);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.28;
    scene=new THREE.Scene();scene.fog=new THREE.FogExp2(0x070611,.0015);
    camera=new THREE.PerspectiveCamera(47,desktop.clientWidth/Math.max(1,desktop.clientHeight),.1,300);camera.position.copy(cameraBase);camera.lookAt(0,0,0);
    world=new THREE.Group();world.rotation.x=-.13;scene.add(world);
    scene.add(new THREE.AmbientLight(0x7774aa,1.0));
    const fill=new THREE.PointLight(0x6d8dff,125,95,1.8);fill.position.set(-20,12,18);scene.add(fill);
    const pink=new THREE.PointLight(0xe47bce,105,90,1.8);pink.position.set(20,-8,-18);scene.add(pink);
    makeStars();
    const sun=makeSolarSystem();
    makeBlackHole(new THREE.Vector3(17,2,3),"GPT",0xffa45c);
    makeBlackHole(new THREE.Vector3(-17,-4,4),"CLAUDE",0x9b82ff);
    makeBlackHole(new THREE.Vector3(1,9,-10),"GEMINI",0x48d9e9);
    return {sun,meteor:addMeteors()};
  }
  let sceneObjects;
  function resize(){if(!renderer)return;const w=Math.max(1,desktop.clientWidth),h=Math.max(1,desktop.clientHeight);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);}
  function selectProject(event){
    const rect=canvas.getBoundingClientRect();pointer.set((event.clientX-rect.left)/rect.width*2-1,-((event.clientY-rect.top)/rect.height*2-1));
    raycaster.setFromCamera(pointer,camera);const hit=raycaster.intersectObjects(projectMeshes,false)[0];
    if(hit&&hit.object.userData.project){const p=hit.object.userData.project;if(typeof window.ideOpenFile==="function")window.ideOpenFile(p.id);}
  }
  function animate(){
    frame=requestAnimationFrame(animate);const t=(performance.now()-startedAt)/1000;
    if(!reduced){
      stars.rotation.y+=.000012;
      currentCameraDistance+=(targetCameraDistance-currentCameraDistance)*.12;
      camera.position.copy(cameraBase).multiplyScalar(currentCameraDistance/41.1);
      camera.lookAt(0,0,0);
      orbitPlanets.forEach((p,i)=>{const a=p.angle+t*p.speed;p.holder.position.set(Math.cos(a)*p.radius,Math.sin(a*.7)*.22,Math.sin(a)*p.radius);p.holder.children[0].rotation.y+=.0025;});
      blackHoles.forEach((h,i)=>{h.disk.material.uniforms.uTime.value=t;h.group.rotation.y+=i%2?.0012:-.001;h.disk2.rotation.z+=.0018;});
      if(sceneObjects?.sun)sceneObjects.sun.children[0].rotation.y+=.001;
      const starTimeUniform=stars.material.uniforms?.uTime;
      if(starTimeUniform)starTimeUniform.value=t;
    }
    renderer.render(scene,camera);
  }
  try{sceneObjects=init();const ro=new ResizeObserver(resize);ro.observe(desktop);animate();}catch(error){console.error("Cinematic universe failed to initialize",error);canvas.style.display="none";}
  const welcomeExplore=document.getElementById("welcomeExplore");\n  welcomeExplore?.addEventListener("click",()=>{const intro=document.getElementById("desktopWelcome");intro?.classList.add("is-dismissed");window.setTimeout(()=>intro?.remove(),380);});\n    canvas.addEventListener("pointerdown",e=>{dragging=true;moved=false;lastX=startX=e.clientX;lastY=startY=e.clientY;canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener("pointermove",e=>{if(!dragging)return;const dx=e.clientX-lastX,dy=e.clientY-lastY;if(Math.abs(e.clientX-startX)+Math.abs(e.clientY-startY)>4)moved=true;world.rotation.y+=dx*.0026;world.rotation.x=clamp(world.rotation.x+dy*.0014,-.48,.35);lastX=e.clientX;lastY=e.clientY;});
  canvas.addEventListener("pointerup",e=>{if(!dragging)return;dragging=false;if(!moved)selectProject(e);});
  canvas.addEventListener("pointercancel",()=>dragging=false);
  // Listen on the desktop container in capture phase: icon/window overlays can otherwise swallow wheel input.
  function zoomBy(delta){
    targetCameraDistance=clamp(targetCameraDistance*Math.exp(delta),18,78);
  }
  desktop.addEventListener("wheel",e=>{
    if(!e.target.closest(".desktop-icon,.taskbar,.window,.start-menu")){e.preventDefault();zoomBy(e.deltaY*.00135);}
  },{passive:false,capture:true});
  const zoomIn=document.getElementById("universeZoomIn"),zoomOut=document.getElementById("universeZoomOut"),zoomReset=document.getElementById("universeZoomReset");
  zoomIn?.addEventListener("click",()=>zoomBy(-.22));
  zoomOut?.addEventListener("click",()=>zoomBy(.22));
  zoomReset?.addEventListener("click",()=>{targetCameraDistance=41.1;world.rotation.set(-.13,0,0);});
  document.addEventListener("keydown",e=>{
    if(e.target.matches("input,textarea,[contenteditable=true]"))return;
    if(e.key==="+"||e.key==="=")zoomBy(-.18);
    if(e.key==="-")zoomBy(.18);
    if(e.key==="0")targetCameraDistance=41.1;
  });
  document.addEventListener("visibilitychange",()=>{if(document.hidden)cancelAnimationFrame(frame);else if(!reduced)animate();});
})();