import * as T from 'three'
import {kit,V} from './mesh.js'
import {createViewInertia} from './handItem.js'

const navy=0x112535,ivory=0xfdf5ce
const brass=0x899496,carbon=0x18293a,metal=0x91a9b7,teal=0x843e28

// Draw the hands in a short near field; the line itself stays in world space.
export function rodView(){
  const rig=new T.Scene()
  const lens=new T.PerspectiveCamera(72,1,.012,6)
  const fill=new T.HemisphereLight(0xfff6ed,0xbbd9ed,1.64)
  const key=new T.DirectionalLight(0xffedd1,2)
  key.position.set(-2,4,2)
  rig.add(fill,key)
  const grip=new T.Group()
  rig.add(grip)
  const b=kit()
  const band=(color,z,r,h)=>b.cyl(color,0,0,z,r,h,Math.PI/2)
  band(0xad6d37,.018,.031,.56)
  band(0xb67749,.012,.032,.46)
  for(const z of [-.237,.135,.231]){
    band(carbon,z,.034,.032)
    band(brass,z-.018,.035,.009)
  }
  band(teal,-.174,.034,.048)
  b.beam(V(0,-.016,-.11),V(-.021,-.113,-.067),.018,carbon)
  b.rock(carbon,-.023,-.12,-.091,.066,.068,.073)
  for(const [z,r,color,w] of [[-.142,.055,metal,.044],[-.18,.061,carbon,.044],[-.213,.058,brass,.022],[-.25,.047,teal,.064],[-.285,.06,brass,.011]]){
    b.cyl(color,-.023,-.116,z,r,w,Math.PI/2)
  }
  for(let i=0;i<10;i++)b.cyl(0xafbbc6,-.023,-.116,-.221-i*.006,.049,.0022,Math.PI/2)
  b.cyl(brass,-.023,-.12,-.087,.031,.16,0,0,Math.PI/2)
  b.add(new T.TorusGeometry(.073,.004,7,23,Math.PI),metal,-.023,-.114,-.178,1,1,1,-.76,0,0)
  // Thumb and individual fingers wrap around the cork.
  b.rock(carbon,.021,-.025,.017,.073,.071,.089)
  b.rock(0x224763,.051,-.011,.057,.056,.071,.072)
  for(let j=0;j<4;j++)b.rock(0x304d60,-.024,.008,-.057+j*.037,.036,.032,.023,.12)
  b.rock(0x24394b,.026,.042,-.033,.037,.023,.069,.24,-.46)
  b.beam(V(.045,-.032,.071),V(.206,-.21,.204),.093,0xffac1b)
  b.beam(V(.043,-.032,.065),V(.08,-.074,.098),.086,navy)
  b.beam(V(.082,-.079,.104),V(.092,-.09,.115),.094,ivory)
  grip.add(b.mesh())
  const crankKit=kit()
  crankKit.beam(V(0,0,0),V(-.024,.088,0),.011,metal)
  crankKit.beam(V(-.024,.088,0),V(-.099,.088,0),.019,navy)
  const crank=crankKit.mesh()
  crank.position.set(-.103,-.12,-.087)
  grip.add(crank)
  const pieces=[]
  for(let i=0;i<22;i++){
    const part=kit(),r=.0137-i*.00046
    part.cyl(i>=20?0xfb6431:carbon,0,.5,0,r,1.04)
    if(i%4===0||i===21){
      part.cyl(brass,0,.18,0,r+.001,.13)
      part.cyl(teal,0,.36,0,r+.001,.128)
      part.add(new T.TorusGeometry(r*1.53,.0024,5,14),metal,0,.52,r*2.34,1,1,1,Math.PI/2)
    }
    const segment=part.mesh()
    pieces.push(segment)
    grip.add(segment)
  }
  const thread=new T.BufferGeometry()
  const linePoints=new T.BufferAttribute(new Float32Array(24*3),3)
  thread.setAttribute('position',linePoints)
  const line=new T.Line(thread,new T.LineBasicMaterial({color:0xccfaf5,opacity:.8,transparent:true}))
  line.frustumCulled=false
  grip.add(line)
  const up=V(0,1,0),a=V(),delta=V(),tip=V()
  const sway=createViewInertia()
  function pose(dt,t,cam,stride,angle,bend,winding,inertia,extra={}){
    const aspect=cam.aspect
    lens.aspect=aspect
    lens.fov=cam.fov
    lens.updateProjectionMatrix()
    const width=Math.min(1,aspect*.84)
    sway.update(dt,cam,1.18,inertia)
    const {posOff,rotOff}=sway
    const tiltX=T.MathUtils.clamp(extra?.tiltX||0,-1,1)
    const tiltY=T.MathUtils.clamp(extra?.tiltY||0,-1,1)
    const shake=T.MathUtils.clamp(extra?.shake||0,0,1)
    const vibX=shake>0?shake*(.0045*Math.sin(t*44)+.0022*Math.cos(t*71)):0
    const vibY=shake>0?shake*(.0065*Math.cos(t*49)+.0025*Math.sin(t*63)):0
    const liftY=tiltY*.048
    grip.position.set(
      .316*width+.014*stride+tiltX*.032+vibX*.3,
      -.225+.007*Math.sin(2*t)+.018*Math.abs(stride)+liftY+vibY*.25,
      -.474
    ).addScaledVector(posOff,.8)
    grip.rotation.set(
      angle+.42*rotOff.x+tiltY*.26+vibY*.85,
      .074*width+.45*rotOff.y-tiltX*.28+vibX*.75,
      -.13+.02*stride+.6*rotOff.z-tiltX*.42,
      'YXZ'
    )
    bend+=.12*Math.abs(rotOff.y)-.24*rotOff.x+shake*.09*Math.sin(t*37)
    if(winding)crank.rotation.x-=dt*14
    a.set(0,0,-.223)
    linePoints.setXYZ(0,-.023,-.113,-.28)
    linePoints.setXYZ(1,0,-.032,-.249)
    for(let i=0;i<pieces.length;i++){
      const u=(i+1)/pieces.length
      const lat=tiltX*.18*u*u+vibX*u*u*3.6
      const vertBend=(bend+vibY*2.4)*u*u
      tip.set(.013*Math.sin(u*Math.PI)+posOff.x*u*u+lat,-vertBend*1.21,-.223-2.12*u+vertBend*.46)
      const seg=pieces[i]
      delta.subVectors(tip,a)
      seg.position.copy(a)
      seg.scale.y=delta.length()
      seg.quaternion.setFromUnitVectors(up,delta.normalize())
      linePoints.setXYZ(i+2,tip.x,tip.y-(.031-.024*u),tip.z)
      a.copy(tip)
    }
    linePoints.needsUpdate=true
    return cam.localToWorld(grip.localToWorld(tip))
  }
  function draw(renderer,dusk){
    fill.intensity=1.76-.58*dusk
    key.color.set(0xfff3dc).lerp(new T.Color(0xff8833),dusk)
    renderer.autoClear=false
    renderer.clearDepth()
    renderer.render(rig,lens)
    renderer.autoClear=true
  }
  return {pose,draw,setPhysicsMode:sway.setPhysicsMode}
}

