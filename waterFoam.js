import * as T from 'three'

const {clamp,smoothstep}=T.MathUtils
const spacing=.42,trailLife=2.6,crownLife=1.15
const flat=()=>0

// Match wakeTrail's display-space palette and exponential fog before HDR conversion.
const lighting=`
  precision highp float;
  uniform float opacity,dusk,cloudiness,linearOutput,fogDensity;
  uniform vec3 fogColor;
  varying vec3 world;
  vec4 waterLight(vec3 color,float alpha){
    color*=mix(vec3(1.),vec3(1.,.73,.58),dusk)*(1.-.23*cloudiness);
    vec3 delta=world-cameraPosition;
    float dist2=dot(delta,delta);
    color=mix(fogColor,color,exp(-dist2*fogDensity*fogDensity));
    if(linearOutput>.5)color=pow(max(color,vec3(0.0)),vec3(2.2));
    float fade=1.-smoothstep(80.,245.,sqrt(dist2));
    return vec4(color,clamp(alpha*opacity,0.,1.)*fade);
  }`

const collarMask=`
  float feather=smoothstep(.075,.22,r)*(1.-smoothstep(.62,.99,r));
  float phase=distorted*mix(2.7,2.25,wadeMode)-age;
  float pulse=1.-smoothstep(.03,.29,abs(fract(phase+.5)-.5));
  float churn=1.-smoothstep(.22,.54,distorted);
  float alpha=feather*(churn*.58+pulse*(.48+.32*speedFactor))*
              (.09+.91*lace)*intensity*mix(1.,.78,wadeMode);`

const trailMask=`
  float patchFade=(1.-smoothstep(.42,.99,r))*(1.-smoothstep(.04,1.,age));
  float wisps=smoothstep(.24+.53*age,.83,lace+.13*bubbles);
  float alpha=patchFade*strength*wisps*(.36+.46*fine);`

const crownMask=`
  float front=1.-smoothstep(.025,.175,abs(distorted-.79));
  float wash=1.-smoothstep(.04,.16,abs(distorted-.56));
  float feather=smoothstep(.32,.52,r)*(1.-smoothstep(.88,.99,r));
  float alpha=(front+.38*wash)*feather*(.28+.86*lace)*
              (1.-smoothstep(.06,1.,age))*(.58+.38*strength);`

function foamMaterial(uniforms,mask){
  return new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:`
      precision highp float;
      attribute float aAge,aStrength,aSeed;
      varying vec3 world,params;
      varying vec2 localPos;
      void main(){
        world=position;
        localPos=uv;
        params=vec3(aAge,aStrength,aSeed);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`${lighting}
      uniform float time,intensity,speedFactor,wadeMode;
      varying vec3 params;
      varying vec2 localPos;
      float hash(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float froth(vec2 p){
        vec2 cell=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(cell),hash(cell+vec2(1.,0.)),f.x),
                   mix(hash(cell+vec2(0.,1.)),hash(cell+1.),f.x),f.y);
      }
      void main(){
        float age=params.x,strength=params.y,r=length(localPos);
        vec2 p=world.xz+params.z*vec2(7.3,-5.8);
        float broad=froth(p*1.36+time*vec2(.13,-.08));
        vec2 curl=vec2(-localPos.y,localPos.x)*(.55+.4*sin(time*1.4+r*7.));
        float fine=froth(p*5.2+curl+broad*1.8-time*vec2(.24,.17));
        float bubbles=froth(p*16.3+fine*1.2+time*.31);
        float film=.32*broad+.4*fine+.28*bubbles;
        float rim=1.-smoothstep(.015,.105,abs(bubbles-.5));
        float lace=smoothstep(.35,.72,film+.12*rim);
        float distorted=r+.16*(broad-.5)+.085*(fine-.5);
        ${mask}
        vec3 color=mix(vec3(0.42,0.85,0.89),vec3(0.95,1.0,0.99),.27+.73*lace);
        gl_FragColor=waterLight(color,alpha);
      }`
  })
}

function dropletMaterial(uniforms){
  return new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      precision highp float;
      attribute float aFade;
      varying vec3 world;
      varying float fade,glint;
      void main(){
        world=(instanceMatrix*vec4(position,1.)).xyz;
        fade=aFade;
        glint=.5+.5*dot(normal,vec3(.36,.8,.48));
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`${lighting}
      varying float fade,glint;
      void main(){
        vec3 color=mix(vec3(.49,.88,.96),vec3(1.),glint);
        gl_FragColor=waterLight(color,fade*(.54+.4*glint));
      }`
  })
}

export function createWaterFoam(scene,{height}={}){
  const elevation=typeof height==='function'?height:flat
  const uniforms={
    time:{value:0},opacity:{value:1},intensity:{value:0},speedFactor:{value:0},wadeMode:{value:0},
    dusk:{value:0},cloudiness:{value:0},linearOutput:{value:0},
    fogColor:{value:new T.Color()},fogDensity:{value:0}
  }
  const meshes=[]
  function add(mesh,name,order){
    mesh.name=name
    mesh.renderOrder=order
    mesh.frustumCulled=mesh.visible=false
    scene.add(mesh)
    meshes.push(mesh)
    return mesh
  }

  // Pack only live patches into each draw. Local XY coordinates stay fixed in
  // the UV buffer while the world positions follow the moving surface.
  function layer(name,grid,capacity,mask,order,lift){
    const geo=new T.BufferGeometry(),points=grid.attributes.position
    const n=points.count,step=grid.index.count
    const uv=new T.BufferAttribute(new Float32Array(n*capacity*2),2)
    const indices=new Uint16Array(step*capacity)
    for(let k=0;k<capacity;k++){
      for(let i=0;i<n;i++)uv.setXY(k*n+i,points.getX(i),-points.getY(i))
      for(let i=0;i<step;i++)indices[k*step+i]=k*n+grid.index.getX(i)
    }
    grid.dispose()
    geo.setIndex(new T.BufferAttribute(indices,1))
    geo.setAttribute('uv',uv)
    function dynamic(key,size){
      const attr=new T.BufferAttribute(new Float32Array(n*capacity*size),size).setUsage(T.DynamicDrawUsage)
      geo.setAttribute(key,attr)
      return attr
    }
    const pos=dynamic('position',3),ages=dynamic('aAge',1)
    const strengths=dynamic('aStrength',1),seeds=dynamic('aSeed',1)
    const mesh=add(new T.Mesh(geo,foamMaterial(uniforms,mask)),name,order)
    let count=0
    function write(x,z,radius,age,strength,seed){
      const offset=count++*n
      for(let i=offset;i<offset+n;i++){
        const wx=x+uv.getX(i)*radius,wz=z+uv.getY(i)*radius
        pos.setXYZ(i,wx,elevation(wx,wz,uniforms.time.value)+lift,wz)
        ages.setX(i,age)
        strengths.setX(i,strength)
        seeds.setX(i,seed)
      }
    }
    function finish(){
      geo.setDrawRange(0,step*count)
      mesh.visible=count>0
      if(count)pos.needsUpdate=ages.needsUpdate=strengths.needsUpdate=seeds.needsUpdate=true
      count=0
    }
    return {mesh,write,finish}
  }

  const patches=Array.from({length:28},()=>({age:trailLife}))
  const bursts=Array.from({length:8},()=>({age:crownLife}))
  const drops=Array.from({length:48},()=>({active:false}))
  const collar=layer('Swimmer collar',new T.RingGeometry(.05,1,36,10),1,collarMask,3,.055)
  const trail=layer('Swim wake',new T.PlaneGeometry(2,2,3,3),patches.length,trailMask,2,.05)
  const crown=layer('Splash crowns',new T.RingGeometry(.3,1,36,5),bursts.length,crownMask,4,.055)
  const spray=add(new T.InstancedMesh(new T.IcosahedronGeometry(.055,0),
    dropletMaterial(uniforms),drops.length),'Splash droplets',5)
  const fade=new T.InstancedBufferAttribute(new Float32Array(drops.length),1).setUsage(T.DynamicDrawUsage)
  spray.geometry.setAttribute('aFade',fade)
  spray.instanceMatrix.setUsage(T.DynamicDrawUsage)
  spray.count=0
  const transform=new T.Object3D(),up=new T.Vector3(0,1,0),velocity=new T.Vector3()

  // climate() installs mirrorHide after the walker is constructed.
  let hidden
  function bindMirror(list){
    if(list===hidden)return
    for(const mesh of meshes){
      const index=hidden?.indexOf(mesh)
      if(index>=0)hidden.splice(index,1)
      list?.push(mesh)
    }
    hidden=list
  }
  bindMirror(scene.userData?.mirrorHide)

  let phase=0,splashEnergy=0,trailCount=0,activeDrops=0,burstCount=0
  let patchCursor=0,burstCursor=0,lastX=NaN,lastZ=NaN,carry=0
  function append(x,z,strength,age){
    const p=patches[patchCursor]
    patchCursor=(patchCursor+1)%patches.length
    p.x=x
    p.z=z
    p.strength=strength
    p.age=age
    p.seed=Math.random()
  }
  function sample(dt,x,z,moving,speedFactor){
    if(!moving){
      lastX=lastZ=NaN
      carry=0
      return
    }
    const dx=x-lastX,dz=z-lastZ,distance=Math.hypot(dx,dz)
    const strength=.48+.52*speedFactor
    if(!Number.isFinite(distance)||distance>8){
      append(x,z,strength,0)
      carry=0
    }else if(distance>0){
      // Carry partial intervals across turns and backdate fast-frame samples.
      let d=spacing-carry
      for(;d<=distance;d+=spacing){
        const f=d/distance
        append(lastX+dx*f,lastZ+dz*f,strength,dt*(1-f))
      }
      carry=spacing-(d-distance)
    }
    lastX=x
    lastZ=z
  }

  function emitSplash(x,z,intensity=1){
    if(!Number.isFinite(x)||!Number.isFinite(z))return
    intensity=clamp(Number.isFinite(intensity)?intensity:1,.25,2)
    splashEnergy=Math.min(2,splashEnergy+intensity)
    const b=bursts[burstCursor]
    burstCursor=(burstCursor+1)%bursts.length
    b.x=x
    b.z=z
    b.age=0
    b.strength=intensity
    b.seed=Math.random()
    burstCount=Math.min(bursts.length,burstCount+1)

    // Fill free slots only. Overlapping bursts keep their own launch heights.
    const amount=Math.round(6+9*intensity),power=Math.sqrt(intensity)
    let spawned=0
    for(const p of drops){
      if(p.active)continue
      const angle=b.seed*Math.PI*2+spawned*2.4+Math.random()*.33
      const sin=Math.sin(angle),cos=Math.cos(angle)
      const radius=.09+Math.random()*.21
      const outward=(.8+Math.random()*2.3)*power
      p.active=true
      p.age=0
      p.x=x+cos*radius
      p.z=z+sin*radius
      p.vx=cos*outward
      p.vz=sin*outward
      p.vy=(2.55+Math.random()*3.65)*power
      p.size=(.42+Math.random()*.58)*power
      activeDrops++
      if(++spawned===amount)break
    }
  }

  function updateDrops(dt,t){
    const drag=Math.exp(-.62*dt)
    activeDrops=0
    for(const p of drops){
      if(!p.active)continue
      if(p.age===0)p.y=elevation(p.x,p.z,t-dt)+.07
      p.age+=dt
      p.x+=p.vx*(1-drag)/.62
      p.z+=p.vz*(1-drag)/.62
      p.vx*=drag
      p.vz*=drag
      p.y+=(p.vy-7.25*dt)*dt
      p.vy-=14.5*dt
      const clearance=p.y-elevation(p.x,p.z,t)
      const alpha=(p.vy<0?smoothstep(clearance,-.04,.22):1)*(1-smoothstep(p.age,1.35,1.6))
      if(alpha<=0){
        p.active=false
        continue
      }
      velocity.set(p.vx,p.vy,p.vz)
      const stretch=1+velocity.length()*.17,s=p.size*Math.sqrt(alpha)
      transform.position.set(p.x,p.y,p.z)
      transform.quaternion.setFromUnitVectors(up,velocity.normalize())
      transform.scale.set(s,s*stretch,s)
      transform.updateMatrix()
      spray.setMatrixAt(activeDrops,transform.matrix)
      fade.setX(activeDrops++,alpha)
    }
    spray.count=activeDrops
    spray.visible=activeDrops>0
    if(activeDrops)spray.instanceMatrix.needsUpdate=fade.needsUpdate=true
  }

  // prepare() updates these shared uniforms after the player update. Explicit
  // overrides use private uniforms so they never change the sky or vessel wake.
  const overrides={dusk:{value:0},cloudiness:{value:0},linearOutput:{value:0}}
  function light(env){
    const live=scene.userData?.wakeLighting
    for(const key in overrides){
      overrides[key].value=env?.[key]??0
      uniforms[key]=env?.[key]==null&&live?.[key]?live[key]:overrides[key]
    }
    uniforms.fogDensity.value=env?.fogDensity??scene.fog?.density??0
    const fog=env?.fogColor??scene.fog?.color
    if(fog!=null)uniforms.fogColor.value.set(fog).convertLinearToSRGB()
  }

  function update(dt,t,info,env){
    bindMirror(scene.userData?.mirrorHide)
    const {x,z,speed=0,wet,wading}=info
    const contact=(wet||wading)&&Number.isFinite(x)&&Number.isFinite(z)
    const speedFactor=clamp(speed/3.6,0,1)
    splashEnergy*=Math.exp(-3.5*dt)
    if(splashEnergy<.001)splashEnergy=0
    if(!contact&&!trailCount&&!burstCount&&!activeDrops){
      collar.mesh.visible=false
      lastX=lastZ=NaN
      carry=0
      return
    }
    uniforms.time.value=t
    uniforms.speedFactor.value=speedFactor
    uniforms.wadeMode.value=wading&&!wet?1:0
    uniforms.intensity.value=.48+.55*speedFactor+.37*splashEnergy
    if(contact){
      phase=(phase+dt*((wet?.78:.56)+speedFactor*1.12))%1
      const radius=(wet?1.62:1.12)+speedFactor*.42+splashEnergy*.13
      collar.write(x,z,radius,phase,1,0)
    }
    collar.finish()

    // Advance old patches first so this frame's interpolated samples age only once.
    for(const p of patches)if(p.age<trailLife)p.age+=dt
    sample(dt,x,z,contact&&wet&&speed>.45,speedFactor)
    trailCount=0
    for(const p of patches){
      if(p.age>=trailLife)continue
      const u=p.age/trailLife,angle=p.seed*Math.PI*2
      const radius=.45+1.4*u*(2-u)
      trail.write(p.x+.24*u*Math.cos(angle),p.z+.24*u*Math.sin(angle),radius,u,p.strength,p.seed)
      trailCount++
    }
    trail.finish()

    burstCount=0
    for(const b of bursts){
      if(b.age>=crownLife)continue
      b.age+=dt
      if(b.age>=crownLife)continue
      const u=b.age/crownLife,extent=2.8*(.65+.45*b.strength)
      crown.write(b.x,b.z,.35+(extent-.35)*u*(2-u),u,b.strength,b.seed)
      burstCount++
    }
    crown.finish()
    if(activeDrops)updateDrops(dt,t)
    if(contact||trailCount||burstCount||activeDrops)light(env)
  }
  function setEffects(level){
    const quality=typeof level==='number'?level:['low','medium','high','extreme'].indexOf(level)
    uniforms.opacity.value=[.62,.78,.91,1][quality]??1
  }
  function hide(){
    phase=splashEnergy=trailCount=activeDrops=burstCount=carry=patchCursor=burstCursor=0
    lastX=lastZ=NaN
    for(const p of patches)p.age=trailLife
    for(const b of bursts)b.age=crownLife
    for(const p of drops)p.active=false
    spray.count=0
    for(const mesh of meshes)mesh.visible=false
  }
  function getDebugInfo(){
    const active=!!(collar.mesh.visible||trailCount||burstCount||activeDrops)
    return {active,splashEnergy,activeDrops,trailCount}
  }
  function dispose(){
    hide()
    bindMirror(undefined)
    for(const mesh of meshes){
      mesh.removeFromParent()
      if(mesh.isInstancedMesh)mesh.dispose()
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
  return {update,emitSplash,setEffects,hide,getDebugInfo,dispose}
}
