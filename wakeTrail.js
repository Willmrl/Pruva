import * as T from 'three'

const capacity=72,spacing=.8,lifetime=7,columns=33
const flat=()=>0

function foamMaterial(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    uniforms:{
      time:{value:0},opacity:{value:1},dusk:{value:0},cloudiness:{value:0},linearOutput:{value:0},
      fogColor:{value:new T.Color()},fogDensity:{value:0}
    },
    vertexShader:`
      attribute vec2 foam;
      varying vec3 world;
      varying vec4 wake;
      void main(){
        world=position;
        wake=vec4(uv,foam);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      uniform float time,opacity,dusk,cloudiness,linearOutput,fogDensity;
      uniform vec3 fogColor;
      varying vec3 world;
      varying vec4 wake;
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
        vec2 p=world.xz;
        float broad=froth(p*.82+time*vec2(.13,-.08));
        float fine=froth(p*3.7+broad*1.8-time*vec2(.24,.17));
        float bubbles=froth(p*11.3+fine*1.2+time*.31);
        float lace=smoothstep(.32,.72,.44*broad+.33*fine+.23*bubbles);
        float u=abs(wake.x*2.-1.);
        float age=wake.y;
        float arm=wake.w+.055*(broad-.5);
        float core=1.-smoothstep(.04,arm,u+.12*(fine-.5));
        float wing=1.-smoothstep(.012,.185,abs(u-arm));
        float fade=(1.-smoothstep(.82,1.,u))*(1.-smoothstep(.18,1.,age));
        float alpha=(core*(.14+.76*lace)+wing*(.09+.51*lace))*fade*wake.z*opacity;
        vec3 color=mix(vec3(.40,.84,.87),vec3(.94,1.,.99),.34+.66*lace);
        color*=mix(vec3(1.),vec3(1.,.73,.58),dusk)*(1.-.23*cloudiness);
        vec3 delta=world-cameraPosition;
        float dist2=dot(delta,delta);
        float visibility=exp(-dist2*fogDensity*fogDensity);
        color=mix(fogColor,color,visibility);
        if(linearOutput>.5)color=pow(color,vec3(2.2));
        gl_FragColor=vec4(color,alpha*(1.-smoothstep(80.,245.,sqrt(dist2))));
      }`
  })
}

export function createWakeTrail(scene,{height}={}){
  const elevation=typeof height==='function'?height:flat
  const points=Array.from({length:capacity},()=>({
    x:0,z:0,rightX:0,rightZ:0,halfWidth:0,age:0,strength:0,speed:0,headingX:0,headingZ:0,
    connected:false,limit:Infinity
  }))
  const geometry=new T.BufferGeometry()
  const vertices=columns*capacity
  function attribute(name,size){
    const attr=new T.BufferAttribute(new Float32Array(vertices*size),size).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute(name,attr)
    return attr
  }
  const position=attribute('position',3),uv=attribute('uv',2),foam=attribute('foam',2)
  const indices=new T.BufferAttribute(new Uint16Array((capacity-1)*(columns-1)*6),1).setUsage(T.DynamicDrawUsage)
  geometry.setIndex(indices)
  const material=foamMaterial(),uniforms=material.uniforms
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Stern wake'
  mesh.frustumCulled=false
  mesh.renderOrder=2
  scene.add(mesh)
  scene.userData?.mirrorHide?.push(mesh)

  let first=0,count=0,lastX=NaN,lastZ=NaN,emitting=false
  function at(i){return points[(first+i)%capacity]}
  function reset(){
    first=count=0
    lastX=lastZ=NaN
    emitting=mesh.visible=false
    geometry.setDrawRange(0,0)
  }
  reset()
  function setEffects(level){
    const quality=typeof level==='number'?level:['low','medium','high','extreme'].indexOf(level)
    uniforms.opacity.value=quality<=0?.42:quality===1 ? .68 : quality===2 ? .86 : 1
    if(!uniforms.opacity.value)reset()
  }

  // Local +Z points aft. Freeze the stern position and cross-section at emission.
  function append(x,z,rx,rz,halfWidth,speed,age){
    const prev=emitting?at(count-1):null
    if(count===capacity){
      first=(first+1)%capacity
      count--
    }
    const p=at(count++)
    p.x=x
    p.z=z
    p.rightX=rx
    p.rightZ=rz
    p.headingX=rz
    p.headingZ=-rx
    p.halfWidth=halfWidth
    p.speed=speed
    p.age=age
    p.strength=Math.min(1,(speed-.5)/12)
    p.connected=false
    p.limit=Infinity
    if(prev){
      // Keep both edges short of the intersection of adjacent cross-sections.
      // This preserves winding on the inside of a tight turn, even on a long hull.
      const dx=x-prev.x,dz=z-prev.z
      const along=Math.min(dx*prev.headingX+dz*prev.headingZ,dx*rz-dz*rx)
      const bend=Math.abs(prev.rightX*rz-prev.rightZ*rx)
      if(along>.001){
        p.connected=true
        if(bend>.0001){
          p.limit=.9*along/bend
          prev.limit=Math.min(prev.limit,p.limit)
        }
      }
    }
    emitting=true
  }

  function sample(dt,state,spec){
    const {x,z,yaw}=state
    const speed=state.speed??state.v??0
    const moved=(x-lastX)**2+(z-lastZ)**2
    if(moved>18*18)reset()
    lastX=x
    lastZ=z
    if(speed<=.5||state.drive<0){
      emitting=false
      return
    }
    const rx=Math.cos(yaw),rz=Math.sin(yaw)
    const stern=spec?.wake?.sternZ??spec?.sternOffset??(spec?.length??11.6)*.46
    const halfWidth=(spec?.wake?.sternWidth??spec?.beam??4.4)*.5
    const sx=x-rz*stern,sz=z+rx*stern
    if(!emitting){
      append(sx,sz,rx,rz,halfWidth,speed,0)
      return
    }
    if(!moved)return
    const prev=at(count-1)
    const dx=sx-prev.x,dz=sz-prev.z
    const distance=Math.sqrt(dx*dx+dz*dz)
    if(distance<spacing)return
    const dot=prev.rightX*rx+prev.rightZ*rz
    if(distance>18||dot<.8||dx*prev.headingX+dz*prev.headingZ<=0){
      emitting=false
      append(sx,sz,rx,rz,halfWidth,speed,0)
      return
    }
    // Fill every crossed interval on fast frames, including across the yaw wrap.
    for(let d=spacing;d<=distance;d+=spacing){
      const f=d/distance
      const ax=prev.rightX+(rx-prev.rightX)*f,az=prev.rightZ+(rz-prev.rightZ)*f
      const inv=1/Math.sqrt(ax*ax+az*az)
      append(prev.x+dx*f,prev.z+dz*f,ax*inv,az*inv,halfWidth,speed,dt*(1-f))
    }
  }

  // Most frames have one continuous strip. Only rewrite indices where a
  // stop or reversal has opened or closed a gap between adjacent rows.
  const links=new Uint8Array(capacity)
  const rowSize=(columns-1)*6
  function linkRow(row,block){
    if(links[block]===row)return
    links[block]=row
    const index=indices.array
    let n=block*rowSize
    for(let col=1;col<columns;col++){
      const i=row*columns+col
      index[n++]=i-columns-1
      index[n++]=i-columns
      index[n++]=i
      index[n++]=i-columns-1
      index[n++]=i
      index[n++]=i-1
    }
    indices.needsUpdate=true
  }
  function rebuild(t){
    let blocks=0
    for(let row=0;row<count;row++){
      const p=at(row)
      if(row&&p.connected)linkRow(row,blocks++)
      const travel=Math.min(p.age*p.speed,capacity*spacing)
      const age=Math.max(p.age/lifetime,(count-1-row)/capacity)
      const spread=.245*travel
      const extent=p.halfWidth*1.5+spread*1.22
      const width=Math.min(p.limit,extent)
      const arm=(p.halfWidth+spread)/extent
      const end=row===count-1?!emitting:!at(row+1).connected
      const strength=row&&p.connected&&!end?p.strength:0
      for(let col=0;col<columns;col++){
        const i=row*columns+col,u=col/(columns-1),side=(u*2-1)*width
        const x=p.x+p.rightX*side,z=p.z+p.rightZ*side
        position.setXYZ(i,x,elevation(x,z,t)+.075,z)
        uv.setXY(i,u,age)
        foam.setXY(i,strength,arm)
      }
    }
    geometry.setDrawRange(0,blocks*rowSize)
    mesh.visible=blocks>0
    position.needsUpdate=uv.needsUpdate=foam.needsUpdate=true
  }

  function update(dt,t,state,vesselSpec,env){
    if(!uniforms.opacity.value)return
    for(let i=0;i<count;i++)at(i).age+=dt
    while(count&&at(0).age>=lifetime){
      first=(first+1)%capacity
      count--
    }
    if(!count)emitting=false
    sample(dt,state,vesselSpec??state.spec)
    if(count<2){
      mesh.visible=false
      geometry.setDrawRange(0,0)
      return
    }
    uniforms.time.value=t
    if(env){
      uniforms.dusk.value=env.dusk??0
      uniforms.cloudiness.value=env.cloudiness??0
      uniforms.linearOutput.value=env.linearOutput??0
    }
    uniforms.fogDensity.value=env?.fogDensity??scene.fog?.density??0
    const fog=env?.fogColor??scene.fog?.color
    if(fog)uniforms.fogColor.value.copy(fog).convertLinearToSRGB()
    rebuild(t)
  }
  function getDebugInfo(){
    const copy=[]
    for(let i=0;i<count;i++){
      const {x,z}=at(i)
      copy.push({x,z})
    }
    return {count,points:copy}
  }
  function dispose(){
    reset()
    const hidden=scene.userData?.mirrorHide
    const index=hidden?.indexOf(mesh)
    if(index>=0)hidden.splice(index,1)
    mesh.removeFromParent()
    geometry.dispose()
    material.dispose()
  }
  return {update,reset,setEffects,getDebugInfo,mesh,dispose}
}
