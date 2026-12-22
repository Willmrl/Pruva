import * as T from 'three'
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js'
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js'
import {SMAAPass} from 'three/addons/postprocessing/SMAAPass.js'

const vertexShader=`
  varying vec2 vUv;
  void main(){
    vUv=uv;
    gl_Position=vec4(position.xy,0.,1.);
  }`

function cinemaPass(){
  return new ShaderPass(new T.ShaderMaterial({
    name:'CinemaPass',depthTest:false,depthWrite:false,vertexShader,
    uniforms:{
      tDiffuse:{value:null},tDepth:{value:null},inverseProjectionMatrix:{value:null},
      pixel:{value:new T.Vector2()},sunScreenPos:{value:new T.Vector2()},
      sunFacing:{value:0},shaftStrength:{value:0},dusk:{value:0}
    },
    fragmentShader:`
      varying vec2 vUv;
      uniform sampler2D tDiffuse;
      uniform highp sampler2D tDepth;
      uniform mat4 inverseProjectionMatrix;
      uniform vec2 pixel,sunScreenPos;
      uniform float sunFacing,shaftStrength,dusk;

      vec3 positionAt(vec2 uv,float depth){
        vec4 p=inverseProjectionMatrix*vec4(uv*2.-1.,depth*2.-1.,1.);
        return p.xyz/p.w;
      }
      float contactAO(vec3 vp,vec3 normal){
        float depth=-vp.z;
        float radius=clamp(.58/(depth*inverseProjectionMatrix[1][1]*pixel.y),3.,26.);
        float obscurance=0.;
        vec2 spiral=vec2(1.,0.);
        for(int i=0;i<8;i++){
          vec2 uv=vUv+spiral*sqrt((float(i)+.5)/8.)*radius*pixel;
          spiral=mat2(-.737369,.675490,-.675490,-.737369)*spiral;
          float d=texture2D(tDepth,uv).r;
          if(d>=.9995)continue;
          vec3 delta=positionAt(uv,d)-vp;
          float r=length(delta);
          float falloff=1.-smoothstep(.18,1.35,r);
          obscurance+=max(dot(normal,delta)/max(.001,r)-.08,0.)*falloff;
        }
        return 1.-min(1.,obscurance*.32)*(1.-smoothstep(150.,240.,depth));
      }
      float sunlight(vec2 toSun){
        float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        vec2 stride=toSun*min(1.,.72/max(.001,length(toSun)))/28.;
        vec2 uv=vUv+stride*jitter;
        float light=0.;
        for(int i=0;i<28;i++){
          if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))break;
          light+=step(.9994,texture2D(tDepth,uv).r)*(1.-float(i)/36.);
          uv+=stride;
        }
        return light/17.5;
      }
      void main(){
        vec3 color=texture2D(tDiffuse,vUv).rgb;
        float depth=texture2D(tDepth,vUv).r;
        vec3 vp=positionAt(vUv,depth);
        // Derivatives must be evaluated before the sky/geometry branch.
        vec3 n=cross(dFdx(vp),dFdy(vp));
        if(depth<.9995&&dot(n,n)>0.){
          float ao=contactAO(vp,normalize(n));
          color*=mix(vec3(.75,.84,.90),vec3(1.),ao);
        }
        if(sunFacing>0.){
          vec2 toSun=sunScreenPos-vUv;
          float phase=1./(1.+6.*dot(toSun,toSun));
          vec3 tint=mix(vec3(1.,.82,.53),vec3(1.,.50,.19),dusk);
          float haze=smoothstep(45.,900.,-vp.z)*.042;
          color+=tint*phase*sunFacing*shaftStrength*(.17*sunlight(toSun)+haze);
        }
        gl_FragColor=vec4(color,1.);
      }`
  }))
}

function gradePass(extreme){
  return new ShaderPass(new T.ShaderMaterial({
    name:'GradePass',depthTest:false,depthWrite:false,vertexShader,
    defines:extreme?{AEGEAN:1}:{},
    uniforms:{tDiffuse:{value:null},exposure:{value:1.04}},
    fragmentShader:`
      varying vec2 vUv;
      uniform sampler2D tDiffuse;
      uniform float exposure;
      void main(){
        vec3 x=max(texture2D(tDiffuse,vUv).rgb,vec3(0.))*exposure;
        vec3 c=clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
        #ifdef AEGEAN
          float y=dot(c,vec3(.2126,.7152,.0722));
          vec3 tone=mix(vec3(.54,1.12,1.42),vec3(1.38,1.08,.58),smoothstep(.16,.86,y));
          c=mix(vec3(y),c,1.05)*mix(vec3(1.),tone,.04);
          vec2 p=vUv-.5;
          c*=1.-.07*smoothstep(.07,.5,dot(p,p));
          c=clamp(c,0.,1.);
        #endif
        c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(vec3(.0031308),c));
        gl_FragColor=vec4(c,1.);
      }`
  }))
}

// A small, static radiance probe. Only its intensity changes with the weather.
function skyProbe(renderer){
  const sky=new T.Scene()
  const dome=new T.Mesh(new T.SphereGeometry(10,24,12),new T.ShaderMaterial({
    side:T.BackSide,
    vertexShader:`varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 dir;
      void main(){
        vec3 d=normalize(dir);
        vec3 c=mix(vec3(.025,.23,.26),vec3(.76,.9,1.),smoothstep(-.7,.04,d.y));
        c=mix(c,vec3(.075,.36,.91),smoothstep(.04,.95,d.y));
        float sun=max(dot(d,normalize(vec3(-70.,112.,43.))),0.);
        gl_FragColor=vec4(c+vec3(1.,.86,.62)*(.65*pow(sun,24.)+7.*pow(sun,680.)),1.);
      }`
  }))
  sky.add(dome)
  const generator=new T.PMREMGenerator(renderer)
  try{
    return generator.fromScene(sky,0,.1,30,{size:128})
  }finally{
    generator.dispose()
    dome.geometry.dispose()
    dome.material.dispose()
  }
}

export function postProcessing(renderer,scene){
  renderer.toneMapping=T.NoToneMapping
  const hdrOutput={value:0},sunView=new T.Vector3()
  let mode='off',probe,sceneRT,cinemaRT,cinema,bloom,grade,smaa
  function setMode(level){
    if(level!=='off'&&(!renderer.capabilities.isWebGL2||
      !(renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float')))){
      level='off'
    }
    if(mode===level)return mode
    scene.environment=null
    sceneRT?.dispose()
    cinemaRT?.dispose()
    cinema?.dispose()
    bloom?.materialHighPassFilter.dispose()
    bloom?.dispose()
    grade?.dispose()
    smaa?.dispose()
    sceneRT=cinemaRT=cinema=bloom=grade=smaa=null
    mode=level
    hdrOutput.value=mode==='off'?0:1
    if(mode==='off')return mode
    const extreme=mode==='extreme'
    if(extreme){
      probe??=skyProbe(renderer)
      scene.environment=probe.texture
      cinema=cinemaPass()
      smaa=new SMAAPass()
      smaa.renderToScreen=true
    }
    bloom=new UnrealBloomPass(new T.Vector2(1,1),extreme?.34:.20,extreme?.56:.42,extreme?.94:.98)
    // Roll into bloom gradually so diffuse white walls stay crisp.
    bloom.highPassUniforms.smoothWidth.value=.58
    grade=gradePass(extreme)
    grade.renderToScreen=!extreme
    return mode
  }
  function resize(width,height,dpr){
    if(mode==='off')return
    const w=Math.max(1,Math.floor(width*dpr)),h=Math.max(1,Math.floor(height*dpr))
    if(sceneRT?.width===w&&sceneRT.height===h)return
    sceneRT?.dispose()
    sceneRT=new T.WebGLRenderTarget(w,h,{
      type:T.HalfFloatType,samples:0,depthTexture:new T.DepthTexture(w,h,T.UnsignedIntType)
    })
    bloom.setSize(w,h)
    if(cinema){
      cinemaRT?.dispose()
      cinemaRT=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthBuffer:false})
      cinema.uniforms.pixel.value.set(1/w,1/h)
      cinema.uniforms.tDepth.value=sceneRT.depthTexture
      smaa.setSize(w,h)
    }
  }
  function render(camera,sunDir,dusk,wx){
    try{
      renderer.setRenderTarget(sceneRT)
      renderer.render(scene,camera)
      if(cinema){
        const u=cinema.uniforms
        u.inverseProjectionMatrix.value=camera.projectionMatrixInverse
        sunView.copy(sunDir).transformDirection(camera.matrixWorldInverse)
        u.sunFacing.value=T.MathUtils.smoothstep(-sunView.z,.15,.72)
        if(u.sunFacing.value>0){
          sunView.applyMatrix4(camera.projectionMatrix)
          u.sunScreenPos.value.set(.5+.5*sunView.x,.5+.5*sunView.y)
        }
        u.dusk.value=dusk
        u.shaftStrength.value=(1-wx.cover*.72)*(.28+.58*dusk+.32*wx.mist)
        cinema.render(renderer,cinemaRT,sceneRT)
      }
      // UnrealBloomPass adds to its read buffer. Depth is no longer needed,
      // so the graded sRGB frame can reuse sceneRT before SMAA.
      const hdr=cinemaRT||sceneRT
      bloom.render(renderer,null,hdr)
      grade.uniforms.exposure.value=1.04+.04*dusk
      grade.render(renderer,cinema?sceneRT:null,hdr)
      if(smaa)smaa.render(renderer,null,sceneRT)
    }finally{
      renderer.setRenderTarget(null)
    }
  }
  return {setMode,resize,render,hdrOutput}
}
