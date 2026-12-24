import {sheltered} from './shipDeck.js'
import * as T from 'three'
import {weather as wx,height} from './swell.js'
import {houses} from './waterfront.js'

const profiles={
 clear:[0,0,0,0],rain:[.65,0,.09,.8],
 storm:[1,1,.14,1],fog:[0,0,1,.72]
}
const cycle=['clear','rain','storm','rain','fog','clear','fog']
const durations=[75,48,64,34,55,108,45]
export function climate(scene,boat,toast,hdrOutput,spec){
 const menu=document.getElementById('weather')
 const lightning=document.getElementById('lightning')
 lightning.checked=!matchMedia('(prefers-reduced-motion: reduce)').matches
 try{const saved=localStorage.getItem('pruva.lightning');if(saved!==null)lightning.checked=saved==='on'}catch{}
 lightning.onchange=()=>{
   if(!lightning.checked)wx.flash=0
   try{localStorage.setItem('pruva.lightning',lightning.checked?'on':'off')}catch{}
 }
 let mode='auto',stage=0,left=durations[0],boltIn=3,thunderIn=Infinity,impactCooldown=0
 function select(){
   mode=menu.value
   stage=0;left=durations[0]
   toast('Hava · '+menu.selectedOptions[0].text)
 }
 menu.onchange=select
 function cycleMode(){
   menu.selectedIndex=(menu.selectedIndex+1)%menu.options.length
   select()
 }
 function evolve(dt){
   if(mode==='auto'&&(left-=dt)<=0){
     stage=(stage+1)%cycle.length
     left=durations[stage]
     toast('Hava değişiyor · '+menu.querySelector('[value='+cycle[stage]+']').text)
   }
   const target=profiles[mode==='auto'?cycle[stage]:mode]
   ;['rain','gale','mist','cover'].forEach((k,i)=>{
     wx[k]=T.MathUtils.damp(wx[k],target[i],mode==='auto'?.27:1.14,dt)
     if(Math.abs(wx[k]-target[i])<.001)wx[k]=target[i]
   })
 }
 // Wind-driven streaks in a repeating volume, independent of camera rotation.
 let rainScale=1
 function setEffects(level){
   rainScale={low:.25,medium:.45,high:.70,extreme:1}[level]
   updateRainRange()
 }
 function updateRainRange(){
   drops.setDrawRange(0,2*Math.floor(count*wx.rain*rainScale))
 }
 const count=7500,coords=new Float32Array(count*6)
 for(let i=0;i<coords.length;i+=6){
   for(let j=0;j<3;j++)coords[i+j]=coords[i+j+3]=Math.random()
 }
 const drops=new T.BufferGeometry()
 drops.setAttribute('position',new T.BufferAttribute(coords,3))
 const rain=new T.LineSegments(drops,new T.ShaderMaterial({
   transparent:true,depthWrite:false,uniforms:{hdrOutput,canopy:{value:false},toDeck:{value:new T.Matrix4()},clock:{value:0},strength:{value:0},gust:{value:0}},
   vertexShader:`
   uniform float clock,strength,gust;
   uniform bool canopy;
   uniform mat4 toDeck;
   varying float opacity;
   void main(){
     vec3 box=vec3(35.,23.,35.);
     vec3 offset=vec3(gust,-16.*clock,gust*.72);
     vec3 p=mod(position*box+offset-cameraPosition+.5*box,box)-.5*box;
     float endPt=float(gl_VertexID%2);
     p+=vec3(1.2*strength,-2.,.86*strength)*endPt*(.14+.19*position.x);
     float d=length(p);
     opacity=strength*(.1+.28*endPt)*smoothstep(1.,4.,d)*(1.-smoothstep(9.,17.,d));
     if(canopy){
       vec3 localPos=(toDeck*vec4(cameraPosition+p,1.)).xyz;
       if(localPos.y<7.49 && localPos.y>4.76 && localPos.x> -3.34 &&
          localPos.x< -.32 && localPos.z> -1.65 && localPos.z<8.56)opacity=0.;
     }
     gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p,1.);
   }`,
   fragmentShader:`varying float opacity;uniform float hdrOutput;
     void main(){
       vec3 color=vec3(.76,.89,1.);
       gl_FragColor=vec4(hdrOutput>.5?pow(color,vec3(2.2)):color,opacity);
     }`
 }))
 rain.frustumCulled=false
 rain.renderOrder=6
 scene.add(rain)
 const bolt=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xe5f6ff,transparent:true,fog:false,depthWrite:false}))
 bolt.frustumCulled=false;bolt.visible=false
 scene.add(bolt)
 const vec=new T.Vector3()
 function strike(cam){
   cam.getWorldDirection(vec)
   const a=Math.atan2(vec.x,vec.z)+(Math.random()-.5)*1.24
   let x=cam.position.x+Math.sin(a)*165,z=cam.position.z+Math.cos(a)*165
   const points=[]
   for(let j=0;j<21;j++){
     const y=4*j,dx=Math.random()*7-3.2,dz=Math.random()*5-2.5
     points.push(x,y,z,x+dx,y+4,z+dz)
     if(j%6===3)points.push(x,y,z,x+8,y-4,z-3,x+8,y-4,z-3,x+11,y-12,z-2)
     x+=dx;z+=dz
   }
   bolt.geometry.dispose()
   bolt.geometry=new T.BufferGeometry()
   bolt.geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
   thunderIn=.58+Math.random()*.64
   if(lightning.checked)wx.flash=1
 }
 // Eject spray from the rail hit by the wave, then let gravity return it to the deck.
 const foam=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshBasicMaterial({color:0xe3f5ff,transparent:true,opacity:.67,depthWrite:false}),440)
 foam.frustumCulled=false
 foam.count=0
 boat.add(foam)
 scene.userData.mirrorHide=[rain,foam]
 const spray=Array.from({length:440},()=>({age:3}))
 const drop=new T.Object3D()
 // A shallow sheet of aerated water spreads over the aft planks and drains away.
 const wash=new T.Mesh(new T.PlaneGeometry(3.37,2.92).rotateX(-Math.PI/2),new T.ShaderMaterial({
   uniforms:{hdrOutput,age:{value:9},side:{value:1},strength:{value:0},wet:{value:0}},
   transparent:true,depthWrite:false,
   vertexShader:`varying vec2 plane;
     void main(){plane=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec2 plane;uniform float age,side,strength,wet,hdrOutput;
     float grain(vec2 p){
       vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
       q+=dot(q,q.yzx+33.33);
       return fract((q.x+q.y)*q.z);
     }
     float frothNoise(vec2 p){
       vec2 cell=floor(p),f=fract(p);
       f=f*f*(3.-2.*f);
       return mix(mix(grain(cell),grain(cell+vec2(1,0)),f.x),
         mix(grain(cell+vec2(0,1)),grain(cell+1.),f.x),f.y);
     }
     void main(){
       vec2 p=plane;
       if(abs(p.x)>1.47&&p.y>1.28)discard;
       vec2 q=p+vec2(age*side,age)*.68;
       float noise=.47*frothNoise(q*6.)+.29*frothNoise(q*17.)+.16*frothNoise(q*49.)+.08*frothNoise(q*113.);
       float distanceIn=min(1.68-side*p.x,1.46-p.y);
       float front=age*3.7-distanceIn+noise*1.08-.31;
       float coverage=smoothstep(.0,.43,front)*(1.-smoothstep(.42,1.65,age))*strength;
       float froth=max(1.-smoothstep(.2,.87,front),smoothstep(.48,.74,noise));
       froth*=smoothstep(.18,.66,noise);
       vec3 water=mix(vec3(.09,.31,.36),vec3(.89,.96,1.),froth);
       vec3 color=mix(vec3(.06,.18,.21),water,coverage);
       gl_FragColor=vec4(hdrOutput>.5?pow(color,vec3(2.2)):color,.18*wet+coverage*(.33+froth*.39));
     }`
 }))
 wash.renderOrder=2
 boat.add(wash)
 scene.userData.mirrorHide.push(wash)
 let cursor=0,activeSpray=0
 function setVessel(next){
   spec=next
   const [width,depth,z]=spec.wash
   wash.scale.set(width/3.37,1,depth/2.92)
   wash.position.set(0,spec.deckY+.013,z)
   wash.material.uniforms.age.value=9
   wash.material.uniforms.wet.value=0
   for(const p of spray)p.age=3
   activeSpray=foam.count=cursor=0
 }
 setVessel(spec)
 function breakWave(dt,t,sound){
   const film=wash.material.uniforms
   film.age.value+=dt
   film.wet.value=Math.max(wx.rain*.66,film.wet.value-dt*.084)
   wash.visible=film.wet.value>.01
   impactCooldown-=dt
   if(activeSpray===0&&wx.gale<=.24){
     if(foam.count)foam.count=0
     return
   }
   if(wx.gale>.24){
     boat.updateMatrixWorld(true)
     let best=-Infinity,bx=0,bz=0
     for(const [z,width] of spec.rails)for(const side of [-1,1]){
       const x=side*width
       vec.set(x,spec.deckY+.004,z).applyMatrix4(boat.matrixWorld)
       const above=height(vec.x,vec.z,t)-vec.y
       if(z>spec.washStart&&above>-.08){
         if(film.age.value>.83){film.age.value=0;film.side.value=side;film.strength.value=.58}
         film.strength.value=Math.max(film.strength.value,Math.min(1,.67+above*.84))
         film.wet.value=1
       }
       if(above>best){best=above;bx=x;bz=z}
     }
     if(best>-.32){
       if(impactCooldown<=0){sound('wave');impactCooldown=.86}
       const n=Math.ceil(dt*(270+780*Math.min(1,best+.32)))
       for(let i=0;i<n;i++){
         const p=spray[cursor++%spray.length]
         p.age=0;p.x=bx;p.z=bz+Math.random()*1.9-.95
         p.dx=-Math.sign(bx)*(.7+Math.random()*3.8)
         p.dz=(Math.random()-.5)*3-bz*.32*(11.6/spec.length)
         p.v=1+Math.random()*4.6;p.r=.012+Math.random()**2*.063
       }
     }
   }
   let n=0
   for(const p of spray){
     if(p.age>1.23)continue
     const a=p.age+=dt,h=a*(p.v-4.9*a),x=p.x+p.dx*a,z=p.z+p.dz*a
     if(h<0&&(Math.abs(x)>spec.sprayWidth||Math.abs(z)>spec.sprayEnd||a>p.v/9.8+.17)){
       p.age=3
       continue
     }
     drop.position.set(x,spec.deckY+.024+Math.max(h,0),z)
     drop.scale.set(p.r,h>0?p.r*1.87:.012,p.r*(h>0?1:2.5))
     drop.updateMatrix()
     foam.setMatrixAt(n++,drop.matrix)
   }
   activeSpray=foam.count=n
   if(n)foam.instanceMatrix.needsUpdate=true
 }
 const gray=new T.Color(0x8295a5),dark=new T.Color(0x354956),fog=new T.Color(0xbbced4)
 function update(dt,t,camera,sun,ambient,sound){
   wx.flash*=Math.exp(-dt*6.2)
   if(wx.gale>.65){
     if((boltIn-=dt)<0){strike(camera);boltIn=6+Math.random()*9}
   }else boltIn=1.8
   if((thunderIn-=dt)<0){sound('thunder');thunderIn=Infinity}
   bolt.visible=wx.flash>.09
   bolt.material.opacity=wx.flash
   const p=camera.position,uniforms=rain.material.uniforms
   const indoors=(spec.platform&&sheltered(boat.worldToLocal(p.clone())))||houses.some(([,x,y,z])=>Math.abs(x-p.x)<4.2&&Math.abs(z-p.z)<3.28&&p.y<y+4)
   rain.visible=wx.rain>.01&&!indoors
   uniforms.canopy.value=!!spec.platform
   if(rain.visible&&spec.platform)uniforms.toDeck.value.copy(boat.matrixWorld).invert()
   uniforms.clock.value=t
   uniforms.gust.value+=dt*(4.1+7.7*wx.gale+Math.sin(t*1.7))
   uniforms.strength.value=wx.rain
   updateRainRange()
   scene.fog.density=.00255+.0045*wx.rain+.003*wx.gale+.036*wx.mist
   scene.fog.color.lerp(gray,wx.cover).lerp(dark,wx.gale).lerp(fog,wx.mist).addScalar(.22*wx.flash)
   sun.intensity=2.24*(1-.93*wx.cover)+1.6*wx.flash
   ambient.intensity*=1-.38*wx.gale
   ambient.intensity+=1.3*wx.flash
   ambient.color.lerp(gray,.44*wx.cover)
   breakWave(dt,t,sound)
 }
 return {cycleMode,evolve,update,setEffects,setVessel}
}
