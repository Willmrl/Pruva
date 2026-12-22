import * as T from 'three'
import {V} from './mesh.js'
import {coastSize,shoreline,splashSites} from './world.js'

import {height,waveCode,weather as wx} from './swell.js'
export {height}
// Tileable wind ripples. Generate once and mip-filter as the surface recedes.
function rippleMap(){
  const n=256,h=new Float32Array(n*n),data=new Uint8Array(n*n*4)
  const sinX=new Float64Array(n),cosX=new Float64Array(n)
  for(let j=1;j<=52;j++){
    const k=3+j*.91,angle=.47+Math.sin(j*78.34)*(.53+j*.017)
    const a=Math.round(k*Math.cos(angle))*Math.PI*2/n,b=Math.round(k*Math.sin(angle))*Math.PI*2/n
    // Advance the x phase once per wave, then reuse it across all rows.
    const sa=Math.sin(a),ca=Math.cos(a)
    sinX[0]=0
    cosX[0]=1
    for(let x=1;x<n;x++){
      sinX[x]=sinX[x-1]*ca+cosX[x-1]*sa
      cosX[x]=cosX[x-1]*ca-sinX[x-1]*sa
    }
    for(let y=0;y<n;y++){
      const phase=y*b+j*2.51,s=Math.sin(phase)/k,c=Math.cos(phase)/k
      for(let x=0;x<n;x++)h[y*n+x]+=sinX[x]*c+cosX[x]*s
    }
  }
  const encode=v=>Math.min(255,Math.max(0,128+v))
  for(let i=0;i<h.length;i++){
    const x=i%256,y=i-x
    data[i*4]=encode((h[y+((x+1)&255)]-h[y+((x+255)&255)])*210)
    data[i*4+1]=encode((h[(i+256)&65535]-h[(i-256)&65535])*210)
    data[i*4+2]=encode(h[i]*85)
    data[i*4+3]=255
  }
  const tex=new T.DataTexture(data,n,n)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.generateMipmaps=true
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.magFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}

export function seaScene(scene,renderer,linearOutput,hdrBoost,sunDirection){
  const sunset={value:0},sunDir={value:sunDirection}
  const extremeOcean={value:0},extremeSky={value:0},mirroring={value:0}
  function setAtmosphere(level){
    extremeSky.value=level==='extreme'?1:0
  }
  const windMap={value:rippleMap()}
  const weather={value:new T.Vector4()},cloudiness={value:0},time={value:0},air={value:new T.Vector3()}
  const sky=new T.Mesh(new T.SphereGeometry(1400,32,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{dusk:sunset,weather,cloudiness,windMap,time,air,
      sunDir,linearOutput,hdrBoost,extremeSky,mirroring},
    vertexShader:`varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 dir;uniform float dusk,cloudiness,time,linearOutput,hdrBoost,extremeSky,mirroring;
      uniform vec3 sunDir;
      uniform vec4 weather;
      uniform vec3 air;
      uniform sampler2D windMap;
      void main(){
        vec3 d=normalize(dir);
        float mu=clamp(dot(d,sunDir),-1.,1.);
        float glow=max(0.,mu);
        float sunDisc=smoothstep(.99924,.99957,glow);
        float altitude=max(d.y,0.);
        vec3 amber=mix(vec3(1.,.92,.73),vec3(1.,.57,.22),dusk);
        vec3 clearSky;
        if(extremeSky>.5){
          // Rayleigh phase and forward Mie lobe through a longer horizon path.
          float horizon=exp(-altitude*5.);
          float rayleigh=.75*(1.+mu*mu);
          float mie=.19/pow(1.81-1.8*mu,1.5);
          vec3 zenith=mix(vec3(.065,.43,.82),vec3(.145,.12,.38),dusk);
          vec3 low=mix(vec3(.44,.83,.91),vec3(.97,.40,.32),dusk);
          clearSky=mix(zenith,low,horizon);
          clearSky+=vec3(.105,.19,.24)*rayleigh*horizon*(1.-.76*dusk);
          clearSky+=amber*(.16*mie/(1.+.31*mie)+horizon*(.055+.28*dusk));
          clearSky=mix(air,clearSky,smoothstep(0.,.07,altitude));
          vec2 q=d.xz/(altitude+.19)*.089;
          vec2 wind=time*vec2(.0017,.0009);
          float broad=texture2D(windMap,q-wind).b;
          float fine=texture2D(windMap,q.yx*2.83-wind.yx*1.7).b;
          float veil=texture2D(windMap,q*5.4-wind*2.2).b;
          float density=.60*broad+.28*fine+.12*veil;
          float clouds=smoothstep(.59,.84,density)*smoothstep(.025,.23,altitude);
          float rim=pow(glow,7.)*(1.-smoothstep(.64,.84,density));
          vec3 base=mix(vec3(.65,.78,.89),vec3(.42,.32,.54),dusk);
          vec3 lit=mix(vec3(.98,.98,.95),vec3(1.,.63,.46),dusk);
          vec3 cloud=mix(base,lit,smoothstep(.23,.79,fine))+.23*rim*amber;
          clearSky=mix(clearSky,cloud,clouds*.82);
          sunDisc*=1.-clouds*.88;
        }else{
          vec3 sky=mix(vec3(.83,.9,.94),vec3(.15,.65,.91),pow(clamp(d.y*1.64,0.,1.),.58));
          sky=mix(sky,vec3(.08,.38,.75),smoothstep(.35,.95,d.y));
          sky+=vec3(1.,.79,.52)*(.35*pow(glow,12.)+.48*pow(glow,180.));
          vec3 sunset=mix(vec3(1.,.69,.45),vec3(.82,.36,.43),smoothstep(.0,.24,d.y));
          sunset=mix(sunset,vec3(.16,.17,.43),smoothstep(.14,.58,d.y));
          sunset+=vec3(.6,.33,.06)*pow(glow,60.);
          clearSky=mix(sky,sunset,dusk);
        }
        float stormMix=min(1.,cloudiness*1.25+weather.z);
        if(cloudiness>.001){
          vec2 uv=d.xz/(.28+max(.0,d.y))*.149-time*vec2(.009,.005);
          float n=texture2D(windMap,uv).b*.55+texture2D(windMap,uv.yx*2.43).b*.31+texture2D(windMap,uv*5.1).b*.14;
          vec3 storm=mix(vec3(.17,.255,.33),vec3(.052,.083,.138),weather.y);
          storm+=vec3(.34,.37,.41)*smoothstep(.22,.82,n);
          storm=mix(air,storm,smoothstep(.0,.41,d.y)*(1.-weather.z*.82));
          clearSky=mix(clearSky,storm,stormMix);
        }
        sunDisc*=1.-stormMix;
        if(hdrBoost>.5){
          clearSky=pow(clamp(clearSky,0.,1.),vec3(2.2));
          clearSky+=amber*(2.2*sunDisc)+weather.w*vec3(.9,1.,1.24);
        }else{
          clearSky+=amber*sunDisc+weather.w*.54;
          if(linearOutput>.5)clearSky=pow(clamp(clearSky,0.,1.),vec3(2.2));
          // The mirror's sRGB framebuffer encodes linear shader output on write.
          else if(mirroring>.5)clearSky=sRGBTransferEOTF(vec4(clearSky,1.)).rgb;
        }
        gl_FragColor=vec4(clearSky,1.);
      }`
  }))
  scene.add(sky)
  const mirror=new T.PerspectiveCamera()
  const clipWater=[new T.Plane(V(0,1,0),.04)]
  let target,reflection='off',mirrorAge=0,mirrorRange=480
  const mirrorMap={value:null},mirrorMix={value:0}
  function setReflection(level){
    reflection=level
    mirrorAge=2
    mirrorMix.value=level==='off'?0:1
    if(level==='off'){
      target?.dispose()
      target=mirrorMap.value=null
      return
    }
    const low=level==='low',extreme=level==='extreme'
    const width=extreme?1024:low?384:512
    mirrorRange=extreme?900:480
    if(target?.width===width)return
    target?.dispose()
    target=new T.WebGLRenderTarget(width,extreme?576:low?224:288,{colorSpace:T.SRGBColorSpace})
    mirrorMap.value=target.texture
  }
  const coast=shoreline()
  const mirrorProjection=new T.Matrix4()
  const material=new T.ShaderMaterial({
    uniforms:{weather,cloudiness,windMap,air,sunDir,linearOutput,hdrBoost,extremeOcean,drive:{value:0},dusk:sunset,time,mirrorMap,mirrorMix,mirrorProjection:{value:mirrorProjection},
      coast:{value:coast.texture},coastCenter:{value:coast.center},size:{value:coastSize},boat:{value:new T.Vector4()},wakeScale:{value:new T.Vector2()}},
    vertexShader:`
      uniform float time,size,drive;
      uniform vec2 wakeScale;
      uniform vec4 weather;
      uniform vec2 coastCenter;
      uniform sampler2D coast;
      uniform vec4 boat;
      varying vec3 world;
      varying vec2 gradient;
      varying float compression;
      varying float breaker;
      ${waveCode}
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        vec2 p=world.xz;
        float fade=1.-smoothstep(110.,420.,distance(cameraPosition.xz,p));
        vec3 h=vec3(0.);
        compression=0.;
        if(fade>.001)h=swell(p,time,compression)*fade;
        vec3 bed=texture2D(coast,(p-coastCenter)/size+.5).rgb;
        float gap=20.4-bed.r*25.5;
        float phase=.88*gap+1.62*time+.48*sin(dot(p,vec2(.28,.11)));
        float front=sin(phase);
        float surf=smoothstep(-2.,.4,gap)*(1.-smoothstep(3.,11.,gap));
        breaker=surf*smoothstep(.47,1.,front);
        float shallows=smoothstep(.7,1.,bed.b);
        world.y=h.x*(1.-(.31+.42*weather.y)*shallows)+(1.+.6*weather.y)*(.245*surf*front+.115*breaker)*fade;
        gradient=h.yz;
        if(surf>.0){
          vec2 st=(p-coastCenter)/size+.5;
          vec2 g=vec2(texture2D(coast,st+vec2(.5/size,0.)).r,texture2D(coast,st+vec2(0.,.5/size)).r)-bed.rr;
          gradient-=g*10.*cos(phase)*surf;
        }
        vec2 q=p-boat.xy;
        float aft=dot(q,vec2(-boat.w,boat.z))*sign(drive)*wakeScale.y;
        float wing=abs(dot(q,boat.zw))*wakeScale.x-2.1-.255*aft;
        world.y+=abs(drive)*.255*exp(-abs(wing)*.79)*smoothstep(-4.,3.,aft)*(1.-smoothstep(9.,44.,aft));
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      uniform float time,size,dusk,drive,cloudiness,linearOutput,hdrBoost,extremeOcean;
      uniform vec2 wakeScale;
      uniform vec3 sunDir;
      uniform vec4 weather;
      uniform vec3 air;
      uniform vec2 coastCenter;
      uniform vec4 boat;
      uniform float mirrorMix;
      uniform mat4 mirrorProjection;
      uniform sampler2D mirrorMap,coast,windMap;
      varying vec3 world;
      varying vec2 gradient;
      varying float compression;
      varying float breaker;
      void main(){
        vec2 p=world.xz;
        vec3 view=normalize(cameraPosition-world);
        float dist=length(cameraPosition-world);
        vec2 uv=(p-coastCenter)/size+.5;
        vec3 bed=texture2D(coast,uv).rgb;
        float depth=world.y+1.28-bed.g*2.55;
        float shelf=bed.b;
        float nearWater=1.-smoothstep(80.,245.,dist);
        float t=time;
        vec2 drift=vec2(.75,.36);
        vec3 a=texture2D(windMap,(p-drift*t)*.069).rgb-.5;
        vec3 b=texture2D(windMap,(p.yx+vec2(-.22,.35)*t)*.156+a.xy*.022).rgb-.5;
        vec3 c=texture2D(windMap,(p-drift*t*.43)*.358+b.xy*.026).rgb-.5;
        vec2 capillary=texture2D(windMap,(p-drift*t*1.62)*.023,-.65).rg-.5;
        vec2 ripples=a.xy*.21+b.yx*.154+c.xy*.112+capillary*.145;
        float fleck=a.z*.42+b.z*.64+c.z*.61;
        vec2 local=vec2(0.);
        float speed=abs(drive),ridge=0.,trail=0.;
        vec2 slope=-gradient+ripples*(1.+.44*weather.x-.65*weather.z);
        if(nearWater>.001){
          vec2 q=p-boat.xy;
          local=vec2(dot(q,boat.zw),dot(q,vec2(-boat.w,boat.z)))*wakeScale;
          float aft=local.y*sign(drive);
          float tail=smoothstep(-4.,3.,aft)*(1.-smoothstep(10.,58.,aft))*speed;
          float side=abs(local.x)-2.1-.255*aft;
          ridge=exp(-abs(side)*.85)*tail;
          trail=(1.-smoothstep(.3,2.6+max(0.,aft)*.115,abs(local.x)))*tail;
          slope+=ripples*(trail+breaker*.55)+boat.zw*sign(local.x)*ridge*.21*cos(3.*side+fleck);
        }
        if(weather.x>.01&&dist<35.){
          vec2 v=p*1.76;
          vec2 cell=floor(v);
          vec3 seed=texture2D(windMap,(cell+.5)/256.).rgb;
          float age=fract(t*2.18+seed.b*9.);
          vec2 d=fract(v)-.5-(seed.xy-.5)*.29;
          float ring=1.-smoothstep(.008,.074,abs(length(d)-age*.44));
          slope+=d*ring*(1.-age)*weather.x*1.56*(1.-smoothstep(12.,35.,dist));
        }
        vec3 normal=normalize(vec3(slope.x,1.,slope.y));
        float facing=clamp(dot(normal,view),0.,1.);
        float f1=1.-facing,f2=f1*f1;
        float fresnel=.045+.955*f2*f2;
        vec3 light=sunDir;
        vec3 ray=reflect(-view,normal);
        float sun=clamp(dot(ray,light),0.,1.);
        float crest=smoothstep(.22,.94,world.y+fleck*.26);
        float scatter=crest*pow(max(0.,dot(view,-light)),2.);
        vec3 deep=mix(vec3(.012,.155,.25),vec3(.012,.44,.54),clamp(.25+facing*.35+world.y*.24+a.z*.15,0.,1.));
        vec3 color=mix(deep,vec3(.018,.65,.67),shelf*.88);
        if(extremeOcean>.5){
          // Beach elevation saturates below 1.28 m. Extend the optical path
          // down the shelf using the shoreline field beyond the sand.
          float waterDepth=max(0.,depth)+19.*pow(1.-shelf,1.65);
          float path=waterDepth/(.66+.34*facing);
          vec3 transmission=exp(-vec3(.92,.22,.105)*path);
          vec3 sand=vec3(.78,.87,.68);
          if(shelf>.08&&nearWater>.001){
            vec2 bedUV=p+normal.xz*.45+view.xz*min(waterDepth,4.)*.28;
            float layer1=texture2D(windMap,bedUV*.105+vec2(.019,-.011)*t+b.xy*.045).b;
            float layer2=texture2D(windMap,bedUV.yx*.181-vec2(.013,.018)*t+a.xy*.038).b;
            vec2 bands=1.-smoothstep(vec2(0.),vec2(.105),abs(vec2(layer1,layer2)-.5));
            float caustics=dot(bands*bands,vec2(.19,.13))+.21*bands.x*bands.y;
            sand+=vec3(.72,1.,.87)*caustics*nearWater*(1.-cloudiness)*shelf;
          }
          vec3 sea=mix(vec3(.018,.19,.37),vec3(.016,.55,.63),shelf);
          sea+=vec3(.008,.104,.115)*(facing+.42*world.y+.23*a.z);
          color=mix(sea,sand,transmission);
          float backlight=pow(max(0.,dot(view,-light+normal*.35)),3.);
          float thin=crest*(.46+.54*smoothstep(.1,.62,compression));
          color+=vec3(.035,.41,.29)*thin*(.16+backlight)*(1.-cloudiness);
        }else{
          color+=vec3(.025,.22,.185)*(scatter+.32*crest);
          float sand=(1.-smoothstep(.0,1.48,depth))*shelf;
          float caustic=0.;
          if(sand>.001){
            float band=max(0.,1.-abs(a.z+b.z*.63+c.z*.19)*5.);
            caustic=band*band*band;
          }
          color=mix(color,vec3(.72,.84,.64)+vec3(.21,.16,.1)*caustic,sand*.86);
        }
        color*=.86+.18*dot(normal,light);
        color*=mix(vec3(1.),vec3(.62,.46,.64),dusk);
        vec3 haze=mix(vec3(.49,.73,.83),vec3(.86,.44,.34),dusk);
        vec3 reflection;
        if(mirrorMix<.5){
          vec3 sky=mix(vec3(.11,.46,.81),vec3(.2,.18,.44),dusk);
          reflection=mix(haze,sky,smoothstep(0.,.75,ray.y));
          reflection=mix(reflection,air,.65*cloudiness);
        }else{
          vec4 clip=mirrorProjection*vec4(p.x,0.,p.y,1.);
          vec2 mirrorUV=clip.xy/clip.w*.5+.5+slope*vec2(.165,.32);
          reflection=texture2D(mirrorMap,clamp(mirrorUV,.002,.998)).rgb;
          reflection=sRGBTransferOETF(vec4(reflection,1.)).rgb;
        }
        reflection=mix(reflection,haze,smoothstep(15.,145.,dist)*.73);
        color=mix(color,reflection,.098+.62*fresnel);
        color=mix(color,color*vec3(.52,.62,.72)+vec3(.019,.037,.052),cloudiness);
        float waveGlitter=0.;
        vec3 sunlight=mix(vec3(1.,.95,.78),vec3(1.,.49,.166),dusk);
        if(sun>.001&&cloudiness<.999){
          color+=(1.-cloudiness)*sunlight*(.15*pow(sun,18.)+.51*pow(sun,160.));
          waveGlitter=pow(sun,1150.);
          if(extremeOcean>.5&&sun>.5&&cloudiness<.99){
            vec3 facet=normalize(normal+vec3(c.x,0.,c.y)*.19+vec3(capillary.x,0.,capillary.y)*.11);
            float nh=clamp(dot(facet,normalize(view+light)),0.,1.);
            // Normalized GGX peak, broadened as individual ripples recede.
            float alpha2=mix(.0016,.00022,nearWater);
            float peak=alpha2/(1.+(alpha2-1.)*nh*nh);
            waveGlitter=min(1.,.38*waveGlitter+1.38*peak*peak);
          }
          waveGlitter*=2.6*(1.-cloudiness);
          if(hdrBoost<.5)color+=sunlight*waveGlitter;
        }
        if(nearWater>.001){
          // Retreating wash, a breaking front and a fine lace edge at the sand.
          float foamPattern=clamp(.47+fleck+a.x*.32,0.,1.);
          float lace=1.-smoothstep(.014,.14+.32*foamPattern,abs(depth+fleck*.15));
          float wash=(1.-smoothstep(.06,1.21,depth))*smoothstep(.34,.71,foamPattern);
          float foam=max(lace,wash)*smoothstep(.58,.92,shelf);
          foam+=breaker*smoothstep(.32,.76,foamPattern+breaker*.12);
          foam+=.075*(1.-weather.y)*crest*smoothstep(.58,.98,foamPattern)*smoothstep(.08,.21,length(gradient));
          // Broken whitecaps form where short waves converge, even on a lower swell.
          float breaking=smoothstep(.46,.96,compression+.105*world.y+.12*a.z);
          float laceWind=smoothstep(.56,.94,foamPattern+.06*breaking);
          foam+=weather.y*breaking*laceWind*.12;
          foam+=.035*weather.y*smoothstep(1.,1.92,world.y)*smoothstep(.08,.62,foamPattern)*(1.-smoothstep(4.,8.,length(local)));
          float edge=length(local/vec2(2.32,5.73));
          color*=.56+.44*smoothstep(.83,1.6,edge);
          foam+=max(0.,1.-abs(edge-1.)*5.)*(.18+speed)*foamPattern;
          foam+=smoothstep(.18,.85,foamPattern)*(ridge*1.55+trail*.83);
          waveGlitter*=1.-clamp(foam,0.,1.)*nearWater;
          color=mix(color,mix(vec3(.94,1.,.99),vec3(.94,.73,.57),dusk),clamp(foam,0.,1.)*nearWater);
        }
        float distanceFade=exp(-dist*dist*.000012);
        color=mix(mix(vec3(.77,.88,.92),vec3(1.,.69,.48),dusk),color,distanceFade);
        float fogDensity=.0045*weather.x+.003*weather.y+.036*weather.z;
        float visibility=exp(-dist*dist*fogDensity*fogDensity);
        color=mix(air,color,visibility);
        if(hdrBoost>.5){
          color=pow(max(color,vec3(0.)),vec3(2.2));
          color+=sunlight*waveGlitter*visibility*distanceFade;
          color+=weather.w*vec3(.35,.49,.66)*visibility;
        }else{
          color+=weather.w*vec3(.18,.24,.3)*visibility;
          if(linearOutput>.5)color=pow(max(color,vec3(0.)),vec3(2.2));
        }
        gl_FragColor=vec4(color,1.);
      }`
  })
  // Dense triangles around the vessel, stretched cells at the horizon.
  function oceanGrid(n){
    const grid=new T.PlaneGeometry(2,2,n,n).rotateX(-Math.PI/2)
    const pos=grid.attributes.position
    const stretch=u=>u*34+u**7*1070
    for(let i=0;i<pos.count;i++)pos.setXYZ(i,stretch(pos.getX(i)),0,stretch(pos.getZ(i)))
    return grid
  }
  const water=new T.Mesh(oceanGrid(140),material)
  function setOceanDetail(level){
    extremeOcean.value=level==='extreme'?1:0
    const n={low:96,medium:140,high:176,extreme:280}[level]
    const previous=water.geometry
    if(previous.parameters.widthSegments===n)return
    water.geometry=oceanGrid(n)
    previous.dispose()
  }
  water.frustumCulled=false
  scene.add(water)
  const look=V(),lastLook=V(),lastEye=V()
  const hidden=[]
  function hide(object){
    hidden.push(object,object.visible)
    object.visible=false
  }
  function hideDistant(list,eye){
    for(const {mesh,x,z,r} of list){
      if((eye.x-x)**2+(eye.z-z)**2>(mirrorRange+r)**2)hide(mesh)
    }
  }
  function reflectScene(camera,effects){
    camera.getWorldDirection(look)
    if(reflection!=='high'&&reflection!=='extreme'&&++mirrorAge<2&&camera.position.distanceToSquared(lastEye)<=.36&&look.dot(lastLook)>=.995)return
    mirrorAge=0
    lastLook.copy(look)
    lastEye.copy(camera.position)
    mirror.copy(camera)
    mirror.position.y*=-1
    look.y*=-1
    mirror.lookAt(look.add(mirror.position))
    mirror.updateMatrixWorld()
    mirrorProjection.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse)
    const {mirrorHide,mirrorCull,islands,staticMeshes}=scene.userData
    const {shadowMap,clippingPlanes}=renderer
    const {autoUpdate,needsUpdate}=shadowMap
    const previous=renderer.getRenderTarget(),lin=linearOutput.value,hdr=hdrBoost.value
    try{
      linearOutput.value=hdrBoost.value=0
      mirroring.value=1
      hide(water)
      hide(effects)
      for(const object of mirrorHide)hide(object)
      for(const object of mirrorCull)hide(object)
      hideDistant(islands,camera.position)
      hideDistant(staticMeshes,camera.position)
      // Leave pending shadow work for the complete scene.
      shadowMap.autoUpdate=shadowMap.needsUpdate=false
      renderer.setRenderTarget(target)
      renderer.clippingPlanes=clipWater
      renderer.render(scene,mirror)
    }finally{
      linearOutput.value=lin
      hdrBoost.value=hdr
      mirroring.value=0
      while(hidden.length){
        const visible=hidden.pop()
        hidden.pop().visible=visible
      }
      shadowMap.autoUpdate=autoUpdate
      shadowMap.needsUpdate=needsUpdate
      renderer.clippingPlanes=clippingPlanes
      renderer.setRenderTarget(previous)
    }
  }
  function prepare(camera,t,state,effects,dusk){
    weather.value.set(wx.rain,wx.gale,wx.mist,wx.flash)
    cloudiness.value=wx.cover
    const fog=scene.fog.color
    // Both shaders mix fog in their display palette before the HDR conversion.
    air.value.set(fog.r**(1/2.2),fog.g**(1/2.2),fog.b**(1/2.2))
    sunset.value=dusk
    coast.update(camera.position)
    sky.position.copy(camera.position)
    water.position.set(camera.position.x,0,camera.position.z)
    material.uniforms.time.value=t
    material.uniforms.drive.value=T.MathUtils.clamp(state.v/15,-1,1)
    material.uniforms.wakeScale.value.set(4.4/state.spec.beam,11.6/state.spec.length)
    material.uniforms.boat.value.set(state.x,state.z,Math.cos(state.yaw),Math.sin(state.yaw))
    if(reflection!=='off')reflectScene(camera,effects)
  }
  return {prepare,setReflection,setOceanDetail,setAtmosphere}
}

export function wake(scene){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=64
  const ctx=canvas.getContext('2d')
  const fade=ctx.createRadialGradient(32,32,0,32,32,32)
  fade.addColorStop(0,'white')
  fade.addColorStop(.62,'#ffffffaa')
  fade.addColorStop(1,'#ffffff00')
  ctx.fillStyle=fade
  ctx.fillRect(0,0,64,64)
  const count=3400
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,opacity:.42}),count)
  const particles=Array.from({length:count},()=>({life:0}))
  const matrices=mesh.instanceMatrix.array
  const tiltSin=Math.sin(1.37),tiltCos=Math.cos(1.37)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.count=0
  mesh.frustumCulled=false
  mesh.renderOrder=3
  scene.add(mesh)
  let cursor=0,budget=0,active=0,cap=count,frameIndex=0
  function setEffects(level){
    cap={low:700,medium:1400,high:2400,extreme:3400}[level]
    active=Math.min(active,cap)
    mesh.count=active
  }
  function spawn(){
    return particles[active<cap?active++:cursor++%cap]
  }
  function reset(){
    cursor=budget=active=mesh.count=0
  }
  function update(dt,t,state,eye){
    for(const site of splashSites){
      if(t<site.next||Math.abs(site.x-eye.x)>52||Math.abs(site.z-eye.z)>52)continue
      const level=height(site.x,site.z,t)
      if(level<site.level+.15||level<height(site.x,site.z,t-.14)+.036)continue
      site.next=t+1.48
      for(let j=0;j<24;j++){
        const p=spawn(),a=site.angle+Math.random()*2.7-1.35
        p.x=site.x+Math.random()*.65-.325
        p.z=site.z+Math.random()*.65-.325
        p.vx=Math.sin(a)*(1+Math.random()*2)
        p.vz=Math.cos(a)*(1+Math.random()*2)
        p.age=0
        p.life=.92+Math.random()*.74
        p.splash=1+Math.random()*3.3
        p.r=.18+Math.random()*.35
      }
    }
    const power=Math.min(1,Math.abs(state.v)/13)
    const sin=Math.sin(state.yaw),cos=Math.cos(state.yaw)
    budget+=dt*985*power*(cap/2400)
    if(!active&&budget<1){
      if(mesh.count)mesh.count=0
      return
    }
    const {bowX,bowZ,sternWidth,sternZ}=state.spec.wake
    while(budget>=1){
      budget--
      const p=spawn()
      const side=Math.random()<.5?-1:1
      const bow=Math.random()<.42
      const across=bow?side*(bowX+Math.random()*.46):(Math.random()-.5)*sternWidth
      const back=(bow?bowZ:sternZ)*Math.sign(state.v)+Math.random()*.8
      const spread=bow?side*(1.6+Math.random()*2.3):across*.55
      const lag=dt*Math.random()*state.v
      p.x=state.x+cos*across-sin*(back+lag)
      p.z=state.z+sin*across+cos*(back+lag)
      p.vx=cos*spread-sin*power
      p.vz=sin*spread+cos*power
      p.age=0
      p.life=bow?.55+Math.random()*1.9:1.5+Math.random()*3
      p.splash=bow?Math.random()*power*5.5:0
      p.r=(bow?.18:.29)+Math.random()*.49
    }
    frameIndex++
    for(let idx=0;idx<active;){
      const p=particles[idx]
      p.life-=dt
      if(p.life<=0){
        particles[idx]=particles[--active]
        particles[active]=p
        continue
      }
      const fresh=p.age===0
      p.age+=dt
      p.x+=p.vx*dt
      p.z+=p.vz*dt
      const spray=Math.max(0,p.splash*p.age-4.9*p.age*p.age)
      if(fresh||spray>0||((frameIndex+idx)&3)===0)p.wy=height(p.x,p.z,t)
      const s=p.r*Math.min(1,p.life*.72)/(1+spray*2)
      const ry=p.age*1.65,cy=Math.cos(ry)*s,sy=Math.sin(ry)*s
      const cx=spray>0?tiltCos:1,sx=spray>0?tiltSin:0
      // Column-major Rx * Ry, uniform scale and translation.
      const m=matrices,i=idx++*16
      m[i]=cy;     m[i+1]=sx*sy; m[i+2]=-cx*sy; m[i+3]=0
      m[i+4]=0;    m[i+5]=cx*s;  m[i+6]=sx*s;   m[i+7]=0
      m[i+8]=sy;   m[i+9]=-sx*cy;m[i+10]=cx*cy; m[i+11]=0
      m[i+12]=p.x; m[i+13]=.095+p.wy+spray; m[i+14]=p.z; m[i+15]=1
    }
    mesh.count=active
    if(active){
      mesh.instanceMatrix.clearUpdateRanges()
      mesh.instanceMatrix.addUpdateRange(0,active*16)
      mesh.instanceMatrix.needsUpdate=true
    }
  }
  return {mesh,update,reset,setEffects}
}
