import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.185.0/build/three.module.js";

(() => {
  const canvas=document.getElementById("universeCanvas");
  const desktop=document.getElementById("desktop");
  if(!canvas||!desktop)return;

  const projects=(window.PORTFOLIO_PROJECTS||[]).filter(p=>p&&p.real).slice(0,12);
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const palette=[0x9c7bff,0x46d9e9,0xff83b8,0x65a7ff,0xffc45d,0x8ce5c5,0xc48cff,0x7cc9ff,0xff9d79,0x9c9cff,0x52dbc1,0xe7a3ff];
  let renderer,scene,camera,world,stars,clock=new THREE.Clock(),frame=0;
  let dragging=false,moved=false,lastX=0,lastY=0,startX=0,startY=0;
  const cameraBase=new THREE.Vector3(0,13,39);
  let targetCameraDistance=41.1,currentCameraDistance=41.1;
  const orbitPlanets=[],projectMeshes=[],galaxies=[],blackHoles=[];
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();

  const rand=(seed)=>{let x=Math.sin(seed*127.1+311.7)*43758.5453;return x-Math.floor(x);};
  function canvasTexture(draw,w=512,h=512){const c=document.createElement("canvas");c.width=w;c.height=h;const ctx=c.getContext("2d");draw(ctx,w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
  const glowTexture=canvasTexture((x,w,h)=>{
    const g=x.createRadialGradient(w/2,h/2,1,w/2,h/2,w*.49);
    g.addColorStop(0,"rgba(255,255,255,1)");g.addColorStop(.08,"rgba(255,239,204,.9)");g.addColorStop(.22,"rgba(255,160,104,.34)");g.addColorStop(.48,"rgba(153,105,255,.12)");g.addColorStop(1,"rgba(60,40,120,0)");
    x.fillStyle=g;x.fillRect(0,0,w,h);
  });
  const nebulaTexture=canvasTexture((x,w,h)=>{
    for(let i=0;i<18;i++){
      const px=rand(i+1)*w,py=rand(i+44)*h,r=70+rand(i+99)*140;
      const g=x.createRadialGradient(px,py,0,px,py,r);
      const colors=["rgba(111,74,214,.18)","rgba(48,161,197,.14)","rgba(217,83,155,.13)","rgba(236,163,91,.12)"];
      g.addColorStop(0,colors[i%4]);g.addColorStop(1,"rgba(8,6,20,0)");
      x.fillStyle=g;x.fillRect(px-r,py-r,r*2,r*2);
    }
  });
  function makeGalaxyTexture(seed,colors){
    return canvasTexture((ctx,w,h)=>{
      const cx=w/2,cy=h/2;
      const core=ctx.createRadialGradient(cx,cy,2,cx,cy,w*.36);
      core.addColorStop(0,"rgba(255,244,220,.95)");
      core.addColorStop(.035,"rgba(255,220,190,.8)");
      core.addColorStop(.12,"rgba(190,157,255,.34)");
      core.addColorStop(.38,"rgba(95,128,255,.10)");
      core.addColorStop(1,"rgba(0,0,0,0)");
      ctx.fillStyle=core;ctx.fillRect(0,0,w,h);
      ctx.save();ctx.translate(cx,cy);ctx.globalCompositeOperation="lighter";
      const armCount=4+(seed%3),outer=w*.43;
      for(let arm=0;arm<armCount;arm++){
        const start=arm*Math.PI*2/armCount+seed*.31;
        const path=new Path2D();
        for(let k=0;k<=240;k++){
          const u=k/240,r=10+u*outer,angle=start+u*5.9;
          const x=Math.cos(angle)*r,y=Math.sin(angle)*r*.72;
          if(k===0)path.moveTo(x,y);else path.lineTo(x,y);
        }
        const grad=ctx.createLinearGradient(0,0,Math.cos(start+5.9)*outer,Math.sin(start+5.9)*outer);
        grad.addColorStop(0,"rgba(255,240,220,.0)");
        grad.addColorStop(.18,colors[0]);
        grad.addColorStop(.58,colors[1]);
        grad.addColorStop(1,colors[2]);
        ctx.strokeStyle=grad;ctx.lineCap="round";ctx.lineWidth=23;ctx.globalAlpha=.24;ctx.shadowColor=colors[1];ctx.shadowBlur=34;ctx.stroke(path);
        ctx.lineWidth=8;ctx.globalAlpha=.34;ctx.shadowBlur=18;ctx.stroke(path);
        ctx.lineWidth=2;ctx.globalAlpha=.55;ctx.shadowBlur=8;ctx.stroke(path);
        // Dark dust lanes sit just inside the luminous arm and give the disc photographic depth.
        ctx.save();ctx.translate(0,0);ctx.rotate(start);
        ctx.beginPath();ctx.moveTo(18,0);ctx.bezierCurveTo(100,-22,210,-75,outer*.82,-outer*.20);
        ctx.strokeStyle="rgba(5,6,18,.46)";ctx.lineWidth=13;ctx.globalAlpha=.36;ctx.shadowBlur=0;ctx.stroke();ctx.restore();
      }
      ctx.globalAlpha=1;ctx.shadowBlur=0;
      for(let i=0;i<2100;i++){
        const r=Math.sqrt(Math.random())*outer,a=Math.random()*Math.PI*2;
        const x=Math.cos(a)*r,y=Math.sin(a)*r*.72;
        const hot=Math.random()>.78;ctx.fillStyle=hot?"rgba(255,236,207,.9)":"rgba(175,205,255,.65)";
        const size=hot?1.4+Math.random()*1.7:.45+Math.random()*1.1;
        ctx.beginPath();ctx.arc(x,y,size,0,Math.PI*2);ctx.fill();
      }
      ctx.restore();
    },1024,1024);
  }
  function sprite(texture,color,opacity=1,blend=THREE.AdditiveBlending){
    return new THREE.Sprite(new THREE.SpriteMaterial({map:texture,color,transparent:true,opacity,depthWrite:false,blending:blend}));
  }
  function makeStars(){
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
  function makeGalaxy({name,position,scale=1,tilt=1.05,arms=4,seed=1,kind="spiral",colors=[0xffd8a0,0x9eb7e8,0x78bfe8],count=9000}){
    const edgeOn=kind==="edge";
    const group=new THREE.Group();
    group.position.copy(position);
    group.scale.setScalar(scale);
    // Spiral systems face the camera enough to reveal their arms; edge-on systems
    // are deliberately tilted almost into the viewing plane.
    group.rotation.set(edgeOn?.055:tilt,seed*.37,edgeOn?.025:.08*seed);
    world.add(group);

    const positions=new Float32Array(count*3);
    const cols=new Float32Array(count*3);
    const sizes=new Float32Array(count);
    const coreColor=new THREE.Color(colors[0]);
    const armColor=new THREE.Color(colors[1]);
    const outerColor=new THREE.Color(colors[2]);
    const maxR=edgeOn?7.4:7.0;
    const pitch=.29;

    for(let i=0;i<count;i++){
      let x=0,z=0,r=0;
      const isCore=Math.random()<(edgeOn?.30:.24);
      if(isCore){
        // A compact, dense, warm central bulge.
        r=Math.pow(Math.random(),2.25)*(edgeOn?2.4:2.2);
        const a=Math.random()*Math.PI*2;
        x=Math.cos(a)*r;
        z=Math.sin(a)*r*(edgeOn?.72:1);
      }else if(edgeOn){
        // Edge-on disc: long, thin stellar plane with a concentrated central bulge.
        x=(Math.random()*2-1)*maxR;
        const radial=Math.sqrt(Math.max(0,1-(x/maxR)*(x/maxR)));
        z=(Math.random()-.5)*(.28+radial*.62);
      }else{
        // Logarithmic spiral arms with natural scatter, rather than painted neon strokes.
        r=1.15+Math.sqrt(Math.random())*(maxR-1.15);
        const arm=Math.floor(Math.random()*arms);
        const base=arm*Math.PI*2/arms;
        const angle=base+Math.log(r/1.15)/Math.tan(pitch)+(Math.random()-.5)*(.12+r*.025);
        x=Math.cos(angle)*r;
        z=Math.sin(angle)*r;
      }
      const thickness=edgeOn?.045:.055+r*.009;
      const y=(Math.random()-.5)*thickness;
      positions.set([x,y,z],i*3);

      const radial=clamp(Math.sqrt(x*x+z*z)/maxR,0,1);
      const color=isCore
        ? coreColor.clone().lerp(new THREE.Color(0xffe8c2),Math.random()*.28)
        : armColor.clone().lerp(outerColor,radial*.58).lerp(coreColor,Math.max(0,1-radial*2.4)*.25);
      const brightness=isCore?.78+Math.random()*.32:.52+Math.random()*.48;
      cols.set([color.r*brightness,color.g*brightness,color.b*brightness],i*3);
      sizes[i]=isCore?.65+Math.random()*.8:.38+Math.random()*.62;
    }

    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.BufferAttribute(positions,3));
    geo.setAttribute("color",new THREE.BufferAttribute(cols,3));
    geo.setAttribute("aSize",new THREE.BufferAttribute(sizes,1));
    const mat=new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,vertexColors:true,blending:THREE.NormalBlending,
      vertexShader:`attribute float aSize;varying vec3 vColor;void main(){vColor=color;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=aSize*(190.0/-mv.z);gl_Position=projectionMatrix*mv;}`,
      fragmentShader:`varying vec3 vColor;void main(){float d=length(gl_PointCoord-.5);float alpha=1.-smoothstep(.12,.5,d);gl_FragColor=vec4(vColor,alpha*.92);}`
    });
    group.add(new THREE.Points(geo,mat));

    if(edgeOn){
      // The dark equatorial dust band is a real 3D strip, not a glow effect.
      const lane=new THREE.Mesh(
        new THREE.BoxGeometry(14.2,.12,.34),
        new THREE.MeshBasicMaterial({color:0x080a12,transparent:true,opacity:.88,depthWrite:false})
      );
      lane.position.set(0,.015,0);
      group.add(lane);
      const bulge=new THREE.Mesh(
        new THREE.SphereGeometry(1,32,24),
        new THREE.MeshBasicMaterial({color:0xffd7a0,transparent:true,opacity:.7})
      );
      bulge.scale.set(1.75,.36,.72);
      group.add(bulge);
      const rim=new THREE.Mesh(
        new THREE.TorusGeometry(2.05,.035,8,120),
        new THREE.MeshBasicMaterial({color:0xd9c5a4,transparent:true,opacity:.24})
      );
      rim.scale.set(1,.22,.48);
      group.add(rim);
    }else{
      // Curved dust lanes follow the inner edge of each logarithmic arm.
      for(let arm=0;arm<arms;arm++){
        const vertices=[];
        const steps=120;
        for(let n=0;n<=steps;n++){
          const u=n/steps,r=1.35+u*(maxR-1.35);
          const a=arm*Math.PI*2/arms+Math.log(r/1.15)/Math.tan(pitch)-.105;
          const x=Math.cos(a)*r,z=Math.sin(a)*r;
          const tx=-Math.sin(a),tz=Math.cos(a);
          const halfWidth=.025+r*.012;
          vertices.push(x-tx*halfWidth,-.018,z-tz*halfWidth,x+tx*halfWidth,-.018,z+tz*halfWidth);
        }
        const indices=[];
        for(let n=0;n<steps;n++){const q=n*2;indices.push(q,q+1,q+2,q+1,q+3,q+2);}
        const dustGeo=new THREE.BufferGeometry();
        dustGeo.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
        dustGeo.setIndex(indices);
        dustGeo.computeVertexNormals();
        const dust=new THREE.Mesh(dustGeo,new THREE.MeshBasicMaterial({color:0x090b13,transparent:true,opacity:.62,side:THREE.DoubleSide,depthWrite:false}));
        group.add(dust);
      }
      const bulge=new THREE.Mesh(
        new THREE.SphereGeometry(1,40,32),
        new THREE.MeshBasicMaterial({color:0xffdfb1,transparent:true,opacity:.72})
      );
      bulge.scale.set(1.18,.48,1.18);
      group.add(bulge);
    }

    group.userData.spin=(seed%2?1:-1)*(.000045+seed*.000012);
    galaxies.push(group);
    return group;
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
    // Distant nebula sheets add depth and color without obscuring the desktop.
    for(let i=0;i<8;i++){const n=sprite(nebulaTexture,[0x7763d9,0x438fb9,0xb45d9d,0xc38d64][i%4],.32);n.position.set((rand(i+1)-.5)*65,(rand(i+30)-.5)*30,-28-i*5);n.scale.set(28+rand(i+5)*20,15+rand(i+7)*13,1);scene.add(n);}
    // A large, clearly visible Milky-Way-style galaxy plus distinct companion galaxies.
    makeGalaxy({name:"MILKY WAY",position:new THREE.Vector3(-10,5,-13),scale:1.28,tilt:1.08,arms:4,seed:2,kind:"spiral",colors:[0xffdfb2,0xb8c9e8,0x76b9e8],count:10500});
    makeGalaxy({name:"ANDROMEDA",position:new THREE.Vector3(16,8,-19),scale:1.02,tilt:.06,arms:4,seed:3,kind:"edge",colors:[0xffdfbd,0xc4c9d5,0x9eb8d8],count:7800});
    makeGalaxy({name:"PINWHEEL",position:new THREE.Vector3(-23,-8,-24),scale:.82,tilt:1.16,arms:5,seed:4,kind:"spiral",colors:[0xffdfbd,0xaec4e8,0x73c6e6],count:7200});
    makeGalaxy({name:"SOMBRERO",position:new THREE.Vector3(24,-9,-8),scale:.78,tilt:.035,arms:4,seed:5,kind:"edge",colors:[0xffdfbd,0xc5cbd8,0x8daed0],count:4800});
    makeGalaxy({name:"WHIRLPOOL",position:new THREE.Vector3(-3,13,-31),scale:.72,tilt:1.02,arms:4,seed:6,kind:"spiral",colors:[0xffe0bd,0xb7c8e8,0x80c8e8],count:4200});
    makeGalaxy({name:"CENTAURUS",position:new THREE.Vector3(7,-14,-20),scale:.62,tilt:.08,arms:4,seed:7,kind:"edge",colors:[0xffdfbd,0xc4cad8,0x91b5d9],count:3400});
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
    frame=requestAnimationFrame(animate);const t=clock.getElapsedTime();
    if(!reduced){
      stars.rotation.y+=.000012;
      currentCameraDistance+=(targetCameraDistance-currentCameraDistance)*.12;
      camera.position.copy(cameraBase).multiplyScalar(currentCameraDistance/41.1);
      camera.lookAt(0,0,0);
      galaxies.forEach(g=>g.rotation.y+=g.userData.spin);
      orbitPlanets.forEach((p,i)=>{const a=p.angle+t*p.speed;p.holder.position.set(Math.cos(a)*p.radius,Math.sin(a*.7)*.22,Math.sin(a)*p.radius);p.holder.children[0].rotation.y+=.0025;});
      blackHoles.forEach((h,i)=>{h.disk.material.uniforms.uTime.value=t;h.group.rotation.y+=i%2?.0012:-.001;h.disk2.rotation.z+=.0018;});
      if(sceneObjects?.sun)sceneObjects.sun.children[0].rotation.y+=.001;
      const starTimeUniform=stars.material.uniforms?.uTime;
      if(starTimeUniform)starTimeUniform.value=t;
    }
    renderer.render(scene,camera);
  }
  try{sceneObjects=init();const ro=new ResizeObserver(resize);ro.observe(desktop);animate();}catch(error){console.error("Cinematic universe failed to initialize",error);canvas.style.display="none";}
  canvas.addEventListener("pointerdown",e=>{dragging=true;moved=false;lastX=startX=e.clientX;lastY=startY=e.clientY;canvas.setPointerCapture(e.pointerId);});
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