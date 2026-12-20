import * as T from 'three'
import {kit,V} from './mesh.js'

const {damp,clamp}=T.MathUtils

// Matches the fisherman sleeve palette in angler.js and the vessel in boat.js.
const jacket=0xffac1b, jacketShade=0xe69412, navy=0x112535, trouser=0x1a3b56
const ivory=0xfdf5ce, skin=0xf0bf96, hair=0x593926, boot=0x16222e
const canvas=0xd8c39b, brass=0xffc247, strap=0x6b432b

function part(build){
  const b=kit()
  build(b)
  return b.mesh()
}

export function createWalker(scene){
  const root=new T.Group()
  const pelvis=new T.Group()
  pelvis.position.set(0,.84,0)
  root.add(pelvis)

  // Pelvis / belt block
  pelvis.add(part(b=>{
    b.box(trouser,0,-.02,0,.34,.16,.21)
    b.box(strap,0,.04,0,.36,.055,.23)
    b.box(brass,0,.04,-.12,.07,.06,.03)
  }))

  const torso=new T.Group()
  torso.position.set(0,.05,0)
  pelvis.add(torso)

  // Yellow sailor raincoat torso, ivory scarf/collar, compact maritime daypack
  torso.add(part(b=>{
    b.box(jacket,0,.25,0,.4,.48,.24)
    b.box(jacketShade,0,.03,0,.42,.12,.26)
    b.box(navy,0,.26,-.125,.055,.45,.025)
    b.box(ivory,0,.49,0,.24,.09,.22)
    b.box(navy,0,.47,-.11,.26,.06,.05)
    // Back pocket/satchel for a distinctive silhouette in 3rd-person view
    b.box(canvas,0,.25,.185,.28,.33,.13)
    b.box(strap,0,.33,.255,.29,.07,.03)
    b.box(brass,0,.29,.265,.06,.06,.03)
    for(const s of [-1,1])b.box(strap,s*.14,.28,.125,.045,.42,.04)
  }))

  const head=new T.Group()
  head.position.set(0,.52,0)
  torso.add(head)

  // Head + sailor cap facing -Z
  head.add(part(b=>{
    b.cyl(skin,0,.04,0,.076,.11)
    b.rock(skin,0,.16,0,.15,.155,.15)
    b.rock(hair,0,.18,.042,.146,.125,.13)
    // Subtle eyes and nose on -Z face
    b.box(navy,-.052,.17,-.135,.026,.024,.02)
    b.box(navy,.052,.17,-.135,.026,.024,.02)
    b.box(0xe2ad84,0,.14,-.148,.028,.038,.028)
    // Sailor watch/captain cap
    b.cyl(navy,0,.265,.005,.156,.105)
    b.cyl(brass,0,.225,0,.16,.03)
    b.box(navy,0,.215,-.145,.175,.028,.11,.14)
  }))

  function makeArm(side){
    const shoulder=new T.Group()
    shoulder.position.set(side*.255,.43,0)
    shoulder.add(part(b=>{
      b.rock(jacket,0,0,0,.082,.082,.082)
      b.cyl(jacket,0,-.14,0,.068,.27)
    }))
    const elbow=new T.Group()
    elbow.position.set(0,-.27,0)
    elbow.add(part(b=>{
      b.cyl(jacket,0,-.11,0,.06,.22)
      b.cyl(navy,0,-.22,0,.064,.055)
      b.cyl(ivory,0,-.185,0,.065,.028)
      b.rock(skin,0,-.275,0,.052,.058,.052)
    }))
    shoulder.add(elbow)
    torso.add(shoulder)
    return {shoulder,elbow}
  }

  function makeLeg(side){
    const hip=new T.Group()
    hip.position.set(side*.105,-.05,0)
    hip.add(part(b=>{
      b.cyl(trouser,0,-.19,0,.084,.38)
    }))
    const knee=new T.Group()
    knee.position.set(0,-.38,0)
    knee.add(part(b=>{
      b.cyl(trouser,0,-.16,0,.074,.32)
      b.cyl(boot,0,-.34,0,.078,.14)
      b.box(boot,0,-.395,-.045,.13,.095,.23)
      b.box(ivory,0,-.44,-.045,.136,.022,.236)
    }))
    hip.add(knee)
    pelvis.add(hip)
    return {hip,knee}
  }

  const leftArm=makeArm(-1), rightArm=makeArm(1)
  const leftLeg=makeLeg(-1), rightLeg=makeLeg(1)

  root.visible=false
  scene.add(root)

  // Subtle expanding water ripple rings for wading and swimming.
  const ripples=[0,1,2].map(()=>{
    const ring=new T.Mesh(
      new T.RingGeometry(.76,1,36).rotateX(-Math.PI/2),
      new T.MeshBasicMaterial({color:0xf2ffff,transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false})
    )
    ring.visible=false
    ring.renderOrder=4
    scene.add(ring)
    return ring
  })
  let rippleClock=0

  // Smoothed pose parameters
  const pose={
    pelvisY:.84, pelvisX:0, pelvisPitch:0,
    torsoPitch:0, torsoYaw:0, torsoRoll:0,
    headPitch:0, headYaw:0,
    lLeg:0, rLeg:0, lKnee:0, rKnee:0,
    lArm:0, rArm:0, lArmZ:.08, rArmZ:-.08, lElbow:.18, rElbow:.18
  }

  function update(dt,t,info){
    const {
      visible,x,y,z,facingYaw,lookYaw,lookPitch,
      speed,maxSpeed,stride,swimPhase,
      grounded,wet,wading,crouchBlend,mantleProgress,
      bank,squash,vertical,waveY,onTower
    }=info

    root.visible=visible
    root.position.set(x,y,z)
    root.rotation.set(0,-facingYaw,0,'YXZ')

    // Water ripples render even in 1st-person when wading or swimming.
    const showRipples=(wet||wading)&&(visible||true)
    if(showRipples){
      rippleClock+=dt*(wet?(.75+speed*.18):(.45+speed*.26))
      ripples.forEach((ring,i)=>{
        const u=(rippleClock+i/3)%1
        ring.visible=true
        ring.position.set(x,waveY+.055,z)
        const baseR=wet?.42:.28
        ring.scale.setScalar(baseR+u*(wet?1.55:1.05))
        ring.material.opacity=(1-u)*(wet?.55:.42)*Math.min(1,.35+speed*.25)
      })
    }else{
      for(const ring of ripples)ring.visible=false
    }

    if(!visible)return

    const moveRatio=clamp(speed/Math.max(1,maxSpeed),0,1.25)
    const runRatio=clamp((speed-4.6)/3.5,0,1)
    const s=Math.sin(stride), c=Math.cos(stride)

    // Targets
    let pelvisY=.84-crouchBlend*.26-squash*.16
    let pelvisX=0, pelvisPitch=0
    let torsoPitch=-crouchBlend*.28-runRatio*.14-moveRatio*.05
    let torsoYaw=0
    let torsoRoll=clamp(bank,-.24,.24)
    let lLeg=0, rLeg=0, lKnee=-crouchBlend*.68, rKnee=-crouchBlend*.68
    let lArm=0, rArm=0, lArmZ=.09, rArmZ=-.09, lElbow=.16, rElbow=.16

    if(mantleProgress>0){
      const m=mantleProgress
      pelvisY=.74+Math.sin(m*Math.PI)*.14
      torsoPitch=-.48*(1-m*.65)
      lArm=2.15*(1-m*.7); rArm=2.15*(1-m*.7)
      lElbow=.75; rElbow=.75
      lLeg=.65*(1-m)+.2; rLeg=-.25*(1-m)
      lKnee=-1.05*(1-m*.5); rKnee=-.55*(1-m*.5)
    }else if(wet){
      // Horizontal buoyant swimming pose
      const sw=Math.sin(swimPhase), cw=Math.cos(swimPhase)
      const swimMove=clamp(speed/3.6,0,1.3)
      pelvisY=.18+Math.sin(t*2.4)*.04
      pelvisPitch=-(.88+.36*swimMove)
      torsoPitch=.22
      torsoYaw=sw*.18*swimMove
      torsoRoll=-cw*.12*swimMove
      lLeg=.12+Math.sin(swimPhase*2)*.38*swimMove
      rLeg=.12-Math.sin(swimPhase*2)*.38*swimMove
      lKnee=-.22-Math.max(0,-Math.sin(swimPhase*2))*.55*swimMove
      rKnee=-.22-Math.max(0,Math.sin(swimPhase*2))*.55*swimMove
      // Freestyle/breaststroke alternating arms
      lArm=1.35+sw*1.1*swimMove
      rArm=1.35-sw*1.1*swimMove
      lArmZ=.38+Math.max(0,cw)*.42*swimMove
      rArmZ=-(.38+Math.max(0,-cw)*.42*swimMove)
      lElbow=.45+Math.max(0,-sw)*.75*swimMove
      rElbow=.45+Math.max(0,sw)*.75*swimMove
    }else if(!grounded && !onTower){
      // Airborne jump / fall pose
      const rising=clamp(vertical/7,-1,1)
      pelvisY=.86
      torsoPitch=-.12-Math.max(0,-rising)*.12
      lLeg=.38+rising*.22
      rLeg=-.28+rising*.12
      lKnee=-.78-Math.max(0,rising)*.28
      rKnee=-.42-Math.max(0,-rising)*.35
      lArm=.48+rising*.42
      rArm=-.32+rising*.38
      lArmZ=.24; rArmZ=-.24
      lElbow=.65; rElbow=.55
    }else{
      // Grounded idle / walk / sprint / crouch / wade
      const wadeLift=wading?.24:0
      const amp=(.48+runRatio*.34)*(1-crouchBlend*.28)*Math.min(1,moveRatio*1.15)
      const bobY=Math.abs(s)*(.032+runRatio*.04)*Math.min(1,moveRatio)
      pelvisY+=bobY+Math.sin(t*2.1)*.008*(1-moveRatio)
      pelvisX=c*.022*Math.min(1,moveRatio)
      torsoYaw=-s*.13*Math.min(1,moveRatio)
      torsoRoll+=-c*.03*Math.min(1,moveRatio)

      lLeg=s*amp+crouchBlend*.35
      rLeg=-s*amp+crouchBlend*.35
      // Bend knee smoothly during leg swing-back / lift
      lKnee=-crouchBlend*.68-Math.max(0,-c)*(amp*.85+wadeLift)-squash*.5
      rKnee=-crouchBlend*.68-Math.max(0,c)*(amp*.85+wadeLift)-squash*.5

      const armAmp=(.42+runRatio*.48)*Math.min(1,moveRatio*1.15)
      lArm=-s*armAmp
      rArm=s*armAmp
      lElbow=.18+runRatio*.85+Math.max(0,lArm)*.45+crouchBlend*.22
      rElbow=.18+runRatio*.85+Math.max(0,rArm)*.45+crouchBlend*.22
      lArmZ=.09+runRatio*.08
      rArmZ=-.09-runRatio*.08
    }

    // Head tracks camera gaze softly within natural neck limits
    const yawDiff=Math.atan2(Math.sin(lookYaw-facingYaw),Math.cos(lookYaw-facingYaw))
    const targetHeadYaw=clamp(-yawDiff,-.72,.72)
    const targetHeadPitch=wet?clamp(lookPitch+.65,-.25,.85):clamp(lookPitch*.62,-.52,.52)

    const k=16
    pose.pelvisY=damp(pose.pelvisY,pelvisY,k,dt)
    pose.pelvisX=damp(pose.pelvisX,pelvisX,k,dt)
    pose.pelvisPitch=damp(pose.pelvisPitch,pelvisPitch,11,dt)
    pose.torsoPitch=damp(pose.torsoPitch,torsoPitch,12,dt)
    pose.torsoYaw=damp(pose.torsoYaw,torsoYaw,k,dt)
    pose.torsoRoll=damp(pose.torsoRoll,torsoRoll,12,dt)
    pose.headPitch=damp(pose.headPitch,targetHeadPitch,14,dt)
    pose.headYaw=damp(pose.headYaw,targetHeadYaw,14,dt)
    pose.lLeg=damp(pose.lLeg,lLeg,18,dt)
    pose.rLeg=damp(pose.rLeg,rLeg,18,dt)
    pose.lKnee=damp(pose.lKnee,lKnee,18,dt)
    pose.rKnee=damp(pose.rKnee,rKnee,18,dt)
    pose.lArm=damp(pose.lArm,lArm,16,dt)
    pose.rArm=damp(pose.rArm,rArm,16,dt)
    pose.lArmZ=damp(pose.lArmZ,lArmZ,14,dt)
    pose.rArmZ=damp(pose.rArmZ,rArmZ,14,dt)
    pose.lElbow=damp(pose.lElbow,lElbow,16,dt)
    pose.rElbow=damp(pose.rElbow,rElbow,16,dt)

    pelvis.position.set(pose.pelvisX,pose.pelvisY,0)
    pelvis.rotation.set(pose.pelvisPitch,0,0,'YXZ')
    torso.rotation.set(pose.torsoPitch,pose.torsoYaw,pose.torsoRoll,'YXZ')
    head.rotation.set(pose.headPitch,pose.headYaw,0,'YXZ')

    leftLeg.hip.rotation.x=pose.lLeg
    rightLeg.hip.rotation.x=pose.rLeg
    leftLeg.knee.rotation.x=pose.lKnee
    rightLeg.knee.rotation.x=pose.rKnee

    leftArm.shoulder.rotation.set(pose.lArm,0,pose.lArmZ,'YXZ')
    rightArm.shoulder.rotation.set(pose.rArm,0,pose.rArmZ,'YXZ')
    leftArm.elbow.rotation.x=pose.lElbow
    rightArm.elbow.rotation.x=pose.rElbow
  }

  function hide(){
    root.visible=false
    for(const ring of ripples)ring.visible=false
  }

  return {root,update,hide}
}
