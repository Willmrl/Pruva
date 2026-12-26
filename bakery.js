import * as T from 'three'
import {kit,V,tau,finish} from './mesh.js'
import {platform,solid,solidCyl} from './terrain.js'
import {doors} from './doors.js'

export const BAKERY_PRODUCTS={
  simit:{code:'simit',name:'Susamlı Simit',heal:18,weight:0.16,verb:'yedin',color:0xc97b2c},
  somun:{code:'somun',name:'Sıcak Somun Ekmek',heal:24,weight:0.42,verb:'yedin',color:0xd68c3e},
  pide:{code:'pide',name:'Tırnaklı Pide',heal:28,weight:0.45,verb:'yedin',color:0xd99446},
  pogaca:{code:'pogaca',name:'Peynirli Poğaça',heal:16,weight:0.14,verb:'yedin',color:0xe0a24b},
  borek:{code:'borek',name:'Su Böreği',heal:30,weight:0.26,verb:'yedin',color:0xe6b252},
  baklava:{code:'baklava',name:'Fıstıklı Baklava',heal:32,weight:0.24,verb:'yedin',color:0x95b842},
  tulumba:{code:'tulumba',name:'Tulumba Tatlısı',heal:22,weight:0.20,verb:'yedin',color:0xcf7d28},
  sutlac:{code:'sutlac',name:'Fırın Sütlaç',heal:26,weight:0.28,verb:'yedin',color:0xf2dfc0},
  pasta:{code:'pasta',name:'Çilekli Yaş Pasta',heal:38,weight:0.34,verb:'yedin',color:0xf7d6dc}
}

const halfPi=Math.PI/2,cream=0xfff3d7,flour=0xffdc92,crust=0xac521e
const oval=new T.SphereGeometry(1,12,8),speck=new T.OctahedronGeometry(1)
const ring=new T.TorusGeometry(1,.26,8,24).rotateX(halfPi)
const rim=new T.TorusGeometry(1,.105,6,20).rotateX(halfPi)
const ridge=new T.CylinderGeometry(1,1,1,5,1,true)

export function buildBakeryItemMesh(code,forWorld=false){
  const meta=BAKERY_PRODUCTS[code]
  if(!meta)return null
  const b=kit(),c=meta.color
  const seed=(x,y,z,a,col=cream)=>b.add(speck,col,x,y,z,.004,.0017,.002,0,a)
  if(code==='simit'){
    b.add(ring,c,0,0,0,.078,.082,.078)
    for(let i=0;i<60;i++){
      const a=tau*i/60,r=.078+.014*Math.sin(i*2.1)
      seed(r*Math.cos(a),.0215-.005*Math.sin(i*2.1)**2,r*Math.sin(a),i*1.7,i%3?cream:flour)
    }
  }else if(code==='somun'){
    b.add(oval,0xe8a251,0,0,0,.156,.056,.073)
    b.add(oval,c,0,.013,0,.153,.054,.071)
    for(const x of [-.077,0,.077]){
      const h=.065-.007*Math.abs(x/.077)
      b.rock(crust,x,h,0,.012,.007,.049,0,-.44,-x*2.7)
      b.rock(flour,x+.003,h+.002,0,.009,.007,.045,0,-.44,-x*2.7)
    }
  }else if(code==='pide'){
    b.add(oval,crust,0,0,0,.15,.019,.105)
    b.add(rim,c,0,.005,0,.136,.15,.095)
    for(let i=-3;i<=3;i++)for(let j=-2;j<=2;j++){
      if((i+j)%2||i*i/14+j*j/8>1)continue
      const x=i*.035,z=j*.029
      b.box(0xeeb35c,x,.014,z,.044,.012,.044,0,Math.PI/4)
      b.add(speck,c,x,.019,z,.031,.007,.029)
      seed(x,.026,z,j+i,i%3?cream:0x61371c)
    }
  }else if(code==='pogaca'){
    b.add(oval,c,0,0,0,.078,.042,.06)
    b.add(oval,0xbf601c,0,.012,-.003,.072,.036,.055)
    b.add(oval,0xf2ac42,-.012,.029,-.012,.046,.02,.034)
    for(let i=0;i<15;i++)seed(.032*Math.sin(i*5),.048-.004*Math.abs(Math.sin(i*5)),.02*Math.cos(i),i,i%3?cream:0x46271a)
  }else if(code==='borek'||code==='baklava'){
    const sweet=code==='baklava',w=sweet?.095:.148,d=sweet?.095:.124,a=sweet?Math.PI/4:0
    const layers=[crust,flour,0xe89932,cream,sweet?0x789424:0xfff5c9,flour,cream,0xec9e30,flour,0xcf741e]
    layers.forEach((paint,i)=>b.box(paint,0,i*.006,0,w+i%2*.003,.0062,d+i%3*.001,0,a))
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const u=i*w*.31,v=j*d*.31
      b.rock(sweet?0xefa12c:c,u*Math.cos(a)+v*Math.sin(a),.057,v*Math.cos(a)-u*Math.sin(a),
        w*.23,.008+.002*Math.sin(i+j),d*.22,0,a)
    }
    if(sweet){
      for(let i=0;i<28;i++){
        const r=.006*Math.sqrt(i)
        b.add(speck,i%4?0x7fb832:0xb9d648,r*Math.cos(i*2.4),.068-.007*i/28,r*Math.sin(i*2.4),.007,.006,.006,0,i)
      }
      b.rock(0xffde79,0,.062,.041,.016,.003,.004)
    }
  }else if(code==='tulumba'){
    for(const [x,y] of [[-.025,0],[.025,0],[0,.041]]){
      b.cyl(crust,x,y,0,.02,.111,halfPi)
      for(let i=0;i<10;i++){
        const a=i*tau/10
        b.add(ridge,i===2?0xffbc4c:c,x+.018*Math.cos(a),y+.018*Math.sin(a),0,.0065,.106,.0065,halfPi)
      }
      for(const s of [-1,1])b.rock(c,x,y,s*.053,.021,.021,.011)
    }
  }else if(code==='sutlac'){
    b.add(new T.CylinderGeometry(.086,.063,.065,20),0xac4829,0,0,0)
    b.add(rim,0xda6b37,0,.031,0,.084,.071,.084)
    b.cyl(c,0,.031,0,.079,.012)
    for(let i=0;i<12;i++){
      const r=.017*Math.sqrt(i),x=r*Math.cos(i*2.4),z=r*Math.sin(i*2.4)
      b.rock(0xd78933,x,.037,z,.017,.002,.012,0,i)
      b.rock(i%3?0x853912:0xbd571e,x,.038,z,.012,.002,.008,0,i)
    }
  }else if(code==='pasta'){
    const layers=[0xe09745,cream,0xd3313d,0xffd791,cream,0xe5a45e,c,0xfffaf1]
    layers.forEach((paint,i)=>b.cyl(paint,0,.014*i,0,i%2?.092:.09,.0142))
    for(let i=0;i<8;i++){
      const a=tau*i/8,x=.066*Math.cos(a),z=.066*Math.sin(a)
      for(let j=0;j<6;j++){
        const t=tau*j/6
        b.add(speck,0xfffdf1,x+.009*Math.cos(t),.115,z+.009*Math.sin(t),.011,.015,.011,0,t,.4)
      }
      if(i%2===0){
        b.rock(0xe5212f,x,.14,z,.02,.026,.02,0,a,.32)
        b.rock(0x629332,x-.006,.163,z,.014,.005,.009,0,a)
        for(let j=0;j<6;j++)seed(x+.018*Math.cos(j),.141,z+.018*Math.sin(j),-j,0xffbb68)
      }
    }
  }
  const mesh=b.mesh()
  mesh.name=meta.name
  if(forWorld)mesh.geometry.center()
  mesh.geometry.computeBoundingBox()
  mesh.geometry.computeBoundingSphere()
  return mesh
}

export function drawBakeryIcon(ctx,code){
  const item=BAKERY_PRODUCTS[code]
  if(!item)return
  const gold='#'+item.color.toString(16),dark='#813912',white='#fff5d6'
  ctx.save()
  ctx.translate(64,66)
  ctx.rotate(-.14)
  ctx.lineJoin=ctx.lineCap='round'
  function ellipse(color,x,y,w,h,a=0){
    ctx.beginPath()
    ctx.ellipse(x,y,w,h,a,0,tau)
    ctx.fillStyle=color
    ctx.fill()
  }
  function line(color,width,...pts){
    ctx.beginPath()
    ctx.moveTo(pts[0],pts[1])
    for(let i=2;i<pts.length;i+=2)ctx.lineTo(pts[i],pts[i+1])
    ctx.strokeStyle=color
    ctx.lineWidth=width
    ctx.stroke()
  }
  ctx.shadowColor='rgba(81,32,8,.52)'
  ctx.shadowBlur=8
  ctx.shadowOffsetY=5
  if(code==='simit'){
    for(const [paint,y,w] of [[dark,4,26],[gold,-1,23],['#ef9a3b',-5,14]]){
      ctx.beginPath()
      ctx.ellipse(0,y,36,26,0,0,tau)
      ctx.strokeStyle=paint
      ctx.lineWidth=w
      ctx.stroke()
      ctx.shadowBlur=ctx.shadowOffsetY=0
    }
    for(let i=0;i<50;i++){
      const a=tau*i/50,r=6*Math.sin(i*2.2)
      ellipse(white,(36+r)*Math.cos(a),-4+(26+r)*Math.sin(a),2.5,1.3,i)
    }
  }else if(['somun','pide','pogaca'].includes(code)){
    const w=code==='pogaca'?41:49,h=code==='somun'?25:33
    ellipse(dark,0,3,w,h)
    ctx.shadowBlur=ctx.shadowOffsetY=0
    ellipse(gold,0,-1,w-1,h-1)
    ellipse('#efac4a',-2,-6,w-6,h-7)
    if(code==='somun'){
      for(const x of [-23,0,23]){
        line(dark,8,x-6,-17,x+5,6)
        line(white,6,x-4,-17,x+7,6)
      }
    }else{
      if(code==='pide'){
        ctx.save()
        ctx.beginPath()
        ctx.ellipse(0,-4,39,23,0,0,tau)
        ctx.clip()
        for(let i=-3;i<=3;i++)for(const s of [-1,1])line('#b45d20',3,i*22-30,-4-30*s,i*22+30,-4+30*s)
        ctx.restore()
      }else{
        ellipse('#c6681d',0,-8,33,23)
        ellipse('#ef9933',-4,-14,25,14)
        line('#ffd774',4,-24,-17,-17,-22,-9,-23)
      }
      for(let i=0;i<18;i++)ellipse(i%4?white:dark,28*Math.sin(5*i),-6+15*Math.cos(i),2.1,1.2,i)
    }
  }else if(code==='borek'||code==='baklava'){
    const sweet=code==='baklava'
    for(const [y,color] of [[17,dark],[12,'#ffe2a0'],[6,sweet?'#748927':'#d08a32'],[0,white],[-5,'#ba5912'],[-10,'#ffbb46']]){
      ctx.beginPath()
      ctx.moveTo(-48,y)
      ctx.lineTo(0,y-29)
      ctx.lineTo(48,y)
      ctx.lineTo(0,y+29)
      ctx.closePath()
      ctx.fillStyle=color
      ctx.fill()
      ctx.shadowBlur=ctx.shadowOffsetY=0
    }
    for(let i=0;i<32;i++){
      const r=4.8*Math.sqrt(i)
      ellipse(sweet?(i%2?'#69871a':'#98c62f'):(i%2?'#d88624':'#ffdb70'),r*Math.cos(i*2.4),-11+.6*r*Math.sin(i*2.4),4,3,i)
    }
  }else if(code==='tulumba'){
    ctx.rotate(-.46)
    for(const x of [-26,26,0]){
      const y=x?0:-6
      line(dark,29,x,y-24,x,y+26)
      ctx.shadowBlur=ctx.shadowOffsetY=0
      for(const dx of [-8,0,8])line(dx?gold:'#ffb441',6,x+dx,y-25,x+dx,y+21)
      ellipse('#f69828',x,y+25,11,6)
      line(white,3,x-1,y-19,x-1,y-8)
    }
  }else if(code==='sutlac'){
    ellipse(dark,0,10,44,29)
    ctx.shadowBlur=ctx.shadowOffsetY=0
    ellipse('#bb4c23',0,6,42,27)
    ellipse('#ee8342',0,-7,48,26)
    ellipse(dark,0,-8,44,23)
    ellipse(gold,0,-7,41,20)
    for(let i=0;i<13;i++)ellipse(i%2?'#c77428':'#843411',30*Math.sin(i*4),-8+11*Math.cos(i),6,3,i*.2)
  }else if(code==='pasta'){
    for(const [y,color] of [[24,dark],[19,'#ec9941'],[12,white],[5,'#c82a38'],[0,'#f8bc63'],[-7,gold],[-15,white]]){
      ellipse(color,0,y,42,17)
      ctx.shadowBlur=ctx.shadowOffsetY=0
    }
    for(let i=0;i<10;i++)ellipse('#fff',34*Math.cos(i*tau/10),-17+12*Math.sin(i*tau/10),8,6)
    for(const x of [-22,0,22]){
      const y=x?-24:-32
      ellipse('#d31e2b',x,y,10,13,.2)
      ellipse('#ff9a82',x-4,y,2,4)
      ellipse('#58913a',x+2,y-11,8,3,-.25)
    }
  }
  ctx.restore()
}

const walnut=0x572d20,oak=0x9a532c,honey=0xc88140,brass=0xe1ac53
const plaster=0xf7e9cf,marble=0xffefd7,brick=0xb14a29,red=0xc54828,linen=0xfbf0d8
const floorY=.069

function canvasMap(w,h,paint){
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  paint(canvas.getContext('2d'))
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

function sign(root,b,x,y,z,w,h,menu=false){
  const map=canvasMap(512,192,ctx=>{
    ctx.fillStyle=menu?'#78401f':'#492419'
    ctx.fillRect(0,0,512,192)
    ctx.strokeStyle='#bd4a27'
    ctx.lineWidth=10
    ctx.strokeRect(6,6,500,180)
    ctx.strokeStyle='#f5bc61'
    ctx.lineWidth=2
    ctx.strokeRect(15,15,482,162)
    ctx.textAlign='center'
    ctx.fillStyle='#ffe3a0'
    for(const u of [26,486])for(const v of [26,166]){
      ctx.beginPath()
      ctx.arc(u,v,5,0,tau)
      ctx.fill()
    }
    ctx.fillStyle='#ffedc3'
    ctx.font=menu?'bold 42px Georgia, serif':'bold 106px Georgia, serif'
    ctx.fillText(menu?'Ekmeğimiz • Simit • Pide':'AHMEK',256,menu?82:111,440)
    ctx.fillStyle='#ffcd70'
    ctx.font='bold 32px Georgia, serif'
    ctx.fillText(menu?'Baklava • Börek • Sütlaç • Pasta':'TAŞ FIRIN & PASTANE',256,menu?139:155,438)
    ctx.fillRect(85,menu?99:120,342,2)
  })
  b.box(walnut,x,y,z-.07,w+.09,h+.09,.13)
  const board=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}))
  board.position.set(x,y,z)
  root.add(board)
}

function tiledFloor(root){
  const map=canvasMap(256,256,ctx=>{
    ctx.fillStyle='#c99a70'
    ctx.fillRect(0,0,256,256)
    for(const x of [0,128])for(const y of [0,128]){
      ctx.fillStyle=x===y?'#ffebc7':'#f3c788'
      ctx.fillRect(x+2,y+2,124,124)
      ctx.strokeStyle='#c18346'
      ctx.strokeRect(x+9,y+9,110,110)
    }
    ctx.translate(128,128)
    ctx.rotate(Math.PI/4)
    ctx.fillStyle='#ab5532'
    ctx.fillRect(-42,-42,84,84)
    ctx.fillStyle='#ffdf99'
    ctx.fillRect(-35,-35,70,70)
    ctx.fillStyle='#347b73'
    for(let i=0;i<4;i++){
      ctx.beginPath()
      ctx.ellipse(0,17,8,14,0,0,tau)
      ctx.fill()
      ctx.rotate(halfPi)
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.repeat.set(10,8)
  const floor=new T.Mesh(new T.PlaneGeometry(8.4,6.4),new T.MeshStandardMaterial({map,roughness:.62}))
  floor.rotation.x=-halfPi
  floor.position.y=floorY
  floor.receiveShadow=true
  root.add(floor)
}

function shell({root,b,windows,block,round}){
  tiledFloor(root)
  b.box(brick,0,-.12,0,8.4,.36,6.4)
  b.box(oak,0,3.18,0,8.4,.24,6.4)
  block(0,0,8.4,6.4,3.06,3.30,'wood',false)
  for(let i=-3;i<=3;i++){
    b.box(walnut,i,3.06,0,.16,.14,6.08)
    block(i,0,.16,6.08,2.99,3.13,'wood',false)
  }
  b.box(plaster,0,1.69,-3.06,8.4,3.38,.3)
  block(0,-3.06,8.4,.3,-1,3.38,'stone',false)
  b.box(plaster,0,3.02,3.08,8.4,.72,.37)
  b.box(walnut,0,2.74,3.17,2.37,.16,.42)
  block(0,3.17,2.37,.42,2.66,3.2,'wood',false)
  for(const s of [-1,1]){
    b.box(plaster,4.06*s,1.69,0,.31,3.38,6.4)
    block(4.06*s,0,.31,6.4,-1,3.38,'stone',false)
    block(2.66*s,3.08,3.12,.37,-1,3.38,'stone',false)
    b.box(plaster,2.66*s,.31,3.08,3.12,.62,.37)
    b.box(plaster,4.04*s,1.62,3.08,.36,2.1,.37)
    windows.box(0xbfe8e6,2.55*s,1.62,3.08,2.74,2.04,.025)
    for(const dx of [1.18,3.92])b.box(walnut,dx*s,1.36,3.08,.16,2.72,.4)
    for(const dx of [2.09,3.01])b.box(oak,dx*s,1.64,3.08,.058,2.04,.095)
    for(const dy of [.63,2.64])b.box(oak,2.55*s,dy,3.1,2.85,.12,.46)
    b.box(oak,2.55*s,2.22,3.08,2.74,.06,.095)
    b.box(brass,2.55*s,.7,3.31,2.85,.035,.055)
    for(const t of [-1,1]){
      b.box(walnut,s*4.1,1.71,t*3.13,.25,3.42,.31)
      b.box(oak,s*4.1,3.13,t*3.13,.36,.3,.42)
    }
    for(let row=0;row<4;row++){
      for(let j=0;j<7;j++)b.box((j+row)%3?brick:0xca6036,s*(1.32+j*.44),.075+row*.146,3.27,.43,.136,.065)
      for(let j=0;j<14;j++)b.box((j+row)%3?brick:0xca6036,s*4.21,.075+row*.146,-2.94+j*.45,.07,.136,.44)
    }
    b.box(oak,s*3.88,1.2,0,.12,.09,5.84)
    for(let i=0;i<14;i++)for(let j=0;j<3;j++)
      b.box((i+j)%2?0xe3a050:0xefb765,s*3.89,.25+j*.36,-2.69+i*.414,.07,.35,.405)
    // Full-width gables face the square. Rounded tile caps run down each slope.
    const pitch=.42
    b.box(walnut,s*2.28,4.34,0,5.03,.18,7.15,0,0,-s*pitch)
    for(let j=0;j<14;j++){
      const u=(j+.5)*4.56/14
      b.box([0xb84727,0xc9562d,0xba4223][j%3],s*u,5.48-u*Math.tan(pitch),0,.38,.11,7.22,0,0,-s*pitch)
    }
    for(let i=0;i<=28;i++)b.beam(V(0,5.53,-3.58+i*.256),V(s*4.6,3.48,-3.58+i*.256),.081,i%3?0xdf6839:0xd65a2c)
    b.box(oak,s*4.12,3.31,0,.31,.21,7.25)
    b.beam(V(s*3.91,2.35,3.29),V(s*3.91,2.98,4.15),.042,walnut)
    // Pots stay outside the jambs and the inward sweep of both leaves.
    const px=s*1.49,pz=3.69
    b.add(new T.CylinderGeometry(.28,.195,.48,12),0xc05b35,px,.24,pz)
    b.cyl(0xe77d48,px,.455,pz,.305,.105)
    b.cyl(0x523522,px,.51,pz,.271,.018)
    round(px,pz,.305,0,.51,'stone')
    for(let i=0;i<15;i++){
      const a=i*2.4,u=px+.22*Math.sin(a),v=pz+.22*Math.cos(a),h=.63+.16*Math.cos(i*3)
      b.rock(i%2?0x508237:0x72943a,u,h,v,.1,.19,.08,0,a,-.65)
      b.rock(i%2?0xdd3262:0xff7495,u,h+.14,v,.081,.074,.084)
    }
  }
  b.box(oak,0,1.2,-2.87,7.8,.09,.13)
  for(let i=0;i<19;i++)for(let j=0;j<3;j++)
    b.box((i+j)%2?0xe3a050:0xefb765,-3.69+i*.41,.25+j*.36,-2.89,.4,.35,.07)
  const gable=new T.Shape()
  gable.moveTo(-4.2,3.28)
  gable.lineTo(0,5.35)
  gable.lineTo(4.2,3.28)
  b.add(new T.ExtrudeGeometry(gable,{depth:6.4,bevelEnabled:false}),plaster,0,0,-3.2)
  b.cyl(brick,0,5.56,0,.13,7.32,halfPi)
  for(let i=0;i<21;i++){
    const u=(i-10)*.39,c=i%2?linen:red
    b.box(c,u,3.09,3.86,.39,.066,1.39,.33)
    b.box(c,u,2.81,4.5,.39,.15,.06)
    b.add(oval,c,u,2.74,4.5,.195,.085,.032)
  }
  sign(root,b,0,4.11,3.42,3.24,1.215)
  sign(root,b,1.34,2.51,-2.78,2.36,.88,true)
  for(const s of [-1,1])b.cyl(brass,1.34+s*.85,2.98,-2.81,.018,.2)
  for(let i=0;i<10;i++){
    b.box(i%2?brick:0xcd6136,-2.45,4.42+i*.178,-2.05,.69,.18,.64)
    b.box(0xe3b487,-2.45,4.5+i*.178,-2.05,.7,.016,.65)
  }
  b.box(walnut,-2.45,6.14,-2.05,.86,.16,.8)
  b.box(0x38231a,-2.45,6.22,-2.05,.56,.04,.5)
}

function oven({root,b,block}){
  const x=-2.45,z=-2.05
  // Keep the mouth behind -1.55, clear of Ahmet even when he turns.
  b.box(0x94725b,x,1.06,z-.35,2.42,1.98,.91)
  b.box(0x735342,x,1.02,z+.04,2.42,.16,.94)
  b.rock(0xcc8c5d,x,1.92,z-.18,1.28,.79,.82)
  b.box(brick,x,2.57,z,.68,.93,.59)
  for(let i=0;i<4;i++)b.box(0xe6b18a,x,2.47+i*.17,z,.7,.02,.61)
  block(x,-2.22,2.42,1.36,floorY,2.05,'stone')
  block(x,z,1.92,1.07,2.05,2.48,'stone')
  block(x,z,.7,.61,2.48,3.06,'stone')
  function arch(base,spring,r,stone){
    const edge=.15
    for(const s of [-1,1]){
      const w=1.21-r
      b.box(0xb18c6c,x+s*(r+w/2),(base+spring)/2,-1.8,w,spring-base,.46)
      for(let i=0;i<3;i++)b.box(i%2?stone:0xb86741,x+s*(r+edge/2),base+(i+.5)*(spring-base)/3,-1.586,edge,(spring-base)/3-.009,.08)
    }
    // Masonry above the arch leaves the aperture open all the way to the fire.
    const shape=new T.Shape()
    shape.moveTo(-1.21,0)
    shape.lineTo(-1.21,r+.09)
    shape.lineTo(1.21,r+.09)
    shape.lineTo(1.21,0)
    shape.absarc(0,0,r,0,Math.PI,false)
    shape.closePath()
    b.add(new T.ExtrudeGeometry(shape,{depth:.41,bevelEnabled:false}),0xc7986c,x,spring,-2)
    for(let j=0;j<15;j++){
      const a=(j+.5)*Math.PI/15
      b.box(j===7?0xf4d9aa:j%2?stone:0xc46a3c,x+(r+edge/2)*Math.cos(a),spring+(r+edge/2)*Math.sin(a),-1.585,
        j===7?.2:edge,(r+.05)*.198,.085,0,0,a)
    }
    b.box(0x341917,x,spring,-1.93,2*r,2*r,.04)
  }
  arch(.08,.33,.58,0xe2b88d)
  arch(1.1,1.36,.69,0xefc296)
  for(let i=0;i<4;i++)for(let j=0;j<6-i;j++){
    const u=x+(j-(5-i)/2)*.174,v=.177+i*.147
    b.cyl(0x60311c,u,v,-1.795,.086,.37,halfPi)
    b.cyl(i%2?0xdc9953:0xe8b978,u,v,-1.606,.072,.014,halfPi)
    b.cyl(0x975329,u+.012,v,-1.597,.025,.009,halfPi)
  }
  for(const s of [-1,1]){
    const u=-.75+s*.158
    b.beam(V(u,.09,-1.8),V(u-.12,2.21,-2.48),.032,oak)
    b.add(oval,honey,u-.11,1.9,-2.38,.147,.316,.038,-.31,0,.055)
    b.box(brass,u-.09,1.65,-2.305,.085,.063,.074,-.31)
  }
  block(-.75,-2.14,.69,.76,floorY,2.23,'wood',false)
  const embers=kit()
  for(let i=0;i<18;i++)embers.rock(i%2?0xff470e:0xffb222,x+.55*Math.sin(i*2.4),1.141,-1.74+.09*Math.cos(i),.108,.054,.066)
  const bed=embers.mesh()
  bed.material=new T.MeshBasicMaterial({vertexColors:true})
  bed.castShadow=false
  root.add(bed)
  const flames=[]
  for(let i=0;i<7;i++){
    const fire=kit()
    fire.cone(0xff5810,0,.16,0,.1,.32,0,0,.19)
    fire.cone(0xffdd5a,0,.103,.04,.065,.22,0,0,-.14)
    const flame=fire.mesh()
    flame.material=new T.MeshBasicMaterial({vertexColors:true})
    flame.position.set(x+(i-3)*.15,1.16,-1.79+.06*Math.sin(i*5))
    flame.castShadow=false
    root.add(flame)
    flames.push(flame)
  }
  const light=new T.PointLight(0xff8a32,2.8,4.6,1.55)
  light.position.set(x,1.48,-1.48)
  root.add(light)
  return t=>{
    const glow=1+.11*Math.sin(13*t)+.07*Math.sin(23*t)
    bed.material.color.setScalar(1.35*glow)
    light.intensity=2.8*glow
    flames.forEach((f,i)=>{
      f.scale.y=1.12+.31*Math.sin(9*t+i*3)+.18*Math.cos(17*t+i)
      f.rotation.z=.17*Math.sin(11*t+i*4)
    })
  }
}

function lamps(root){
  const glowMap=canvasMap(64,64,ctx=>{
    const light=ctx.createRadialGradient(32,32,0,32,32,32)
    light.addColorStop(0,'#fff6d9')
    light.addColorStop(.22,'#ffcc75aa')
    light.addColorStop(1,'#ff982800')
    ctx.fillStyle=light
    ctx.fillRect(0,0,64,64)
  })
  const glow=new T.SpriteMaterial({map:glowMap,blending:T.AdditiveBlending,depthWrite:false,opacity:.46})
  const bulb=new T.MeshBasicMaterial({color:0xffe2a2})
  const pendants=[-2.5,0,2.5].map(x=>{
    const lamp=kit()
    lamp.cyl(walnut,0,-.195,0,.014,.39)
    lamp.cyl(brass,0,-.35,0,.065,.107)
    lamp.add(new T.CylinderGeometry(.075,.209,.142,16),brass,0,-.46,0)
    lamp.cyl(0xffd27a,0,-.533,0,.215,.023)
    const m=lamp.mesh()
    m.position.set(x,3.05,1.08)
    const ball=new T.Mesh(oval,bulb)
    ball.position.y=-.55
    ball.scale.set(.118,.086,.118)
    const halo=new T.Sprite(glow)
    halo.position.y=-.61
    halo.scale.set(.88,.88,1)
    m.add(ball,halo)
    root.add(m)
    return m
  })
  return t=>pendants.forEach((lamp,i)=>lamp.rotation.z=.026*Math.sin(1.52*t+i))
}

function simitStack(stock,x,y,z,count){
  for(let i=0;i<count;i++)stock('simit',x,y+i*.044,z,i*.53,0,i===count-1)
}

function racks({b,block,round,stock}){
  for(const side of [false,true]){
    const x=side?3.55:1.96,z=side?-.01:-2.56,w=side?3.82:3.08,yaw=side?-halfPi:0
    const px=(u,v)=>side?x-v:x+u,pz=(u,v)=>side?z+u:z+v
    const plank=(c,u,y,v,width,height,depth,tilt=0)=>
      b.box(c,px(u,v),y,pz(u,v),width,height,depth,tilt,yaw)
    const top=side?2.3:1.985
    block(x,z,side?.64:w,side?w:.64,floorY,top,'wood')
    plank(walnut,0,top-.055,0,w,.11,.64)
    plank(oak,0,.232,0,w,.325,.6)
    for(let i=-1;i<=1;i++)plank(oak,i*(w/2-.045),top/2,0,.09,top,.6)
    for(let j=0;j<4;j++){
      const h=.49+j*(side?.44:.374)
      for(let i=0;i<6;i++)plank(i%2?honey:0xde9b50,0,h+.048-i*.02,-.25+i*.1,w,.046,.093,.2)
      plank(oak,0,h-.008,.297,w,.127,.046)
      plank(brass,0,h+.046,.32,w,.016,.01)
      const n=side?10:8
      for(let i=0;i<n;i++){
        const u=(i+.5)*w/n-w/2
        const code=['somun','pide','pogaca','somun'][(j+(i>=n/2?1:0))%4]
        if(j===0&&i<3){
          simitStack(stock,px(u,.11),h+.014,pz(u,.11),6)
        }else{
          for(const v of [-.12,.118])stock(code,px(u,v),h+.026-v*.2,pz(u,v),yaw,.2)
        }
      }
    }
  }
  // Long baguettes upright in a banded wooden bin at the end of the back rack.
  b.cyl(oak,-.02,.408,-2.52,.294,.68)
  for(const h of [.16,.68])b.cyl(brass,-.02,h,-2.52,.299,.044)
  for(let i=0;i<7;i++){
    const u=-.02+.176*Math.sin(i*2.4),v=-2.52+.176*Math.cos(i*2.4),a=.19*Math.sin(i)
    b.add(oval,i%2?honey:0xec9e49,u,.977,v,.062,.426,.062,.17,0,a)
    for(let j=0;j<4;j++)b.rock(flour,u-.1*j*a,1+j*.1,v+.059+j*.012,.034,.009,.008,0,0,.49)
  }
  round(-.02,-2.52,.299,floorY,.75,'wood')
}

function showcase({root,b,glass,block,stock}){
  const x=1.615,z=-.15,w=2.73
  block(x,z,w,.94,floorY,1.51,'stone')
  b.box(marble,x,.35,z,w,.56,.94)
  b.box(oak,x,.135,z,w+.005,.13,.94)
  b.box(0xd69757,x,.37,.32,w-.16,.316,.02)
  for(let i=0;i<8;i++)b.box(0xffebc4,.46+i*.33,.37,.334,.153,.153,.013,0,0,Math.PI/4)
  b.box(brass,x,.63,z,w,.043,.94)
  for(const h of [1.027,1.485]){
    for(const s of [-1,1]){
      b.box(brass,x,h,z+s*.45,w,.043,.04)
      b.box(brass,x+s*1.345,h,z,.04,.043,.86)
    }
    glass.box(0xe6ffff,x,h,z,w-.08,.018,.86)
  }
  for(const s of [-1,1]){
    glass.box(0xd3f8ff,x+s*1.347,1.06,z,.018,.82,.9)
    glass.box(0xd3f8ff,x,1.06,z+s*.454,w-.07,.82,.018)
    for(const t of [-1,1])b.box(brass,x+s*1.338,1.06,z+t*.444,.051,.87,.051)
  }
  const strip=kit()
  for(const h of [1.0,1.459])strip.box(0xffe4a6,x,h,.24,2.57,.02,.036)
  const lights=strip.mesh()
  lights.material=new T.MeshBasicMaterial({vertexColors:true})
  lights.castShadow=false
  root.add(lights)
  const light=new T.PointLight(0xffce84,.48,1.96,1.4)
  light.position.set(x,1.3,-.07)
  root.add(light)
  const rows=[['borek','tulumba','baklava'],['sutlac','baklava','pasta']]
  rows.forEach((row,j)=>row.forEach((code,i)=>{
    const u=x+(i-1)*.876,h=.675+j*.4
    b.box(brass,u,h,z,.832,.036,.754)
    b.box(0xa5672f,u,h+.019,z,.79,.005,.71)
    const cols=code==='pasta'||code==='sutlac'?3:4
    for(let k=0;k<cols;k++)for(let l=0;l<3;l++)
      stock(code,u+.75*((k+.5)/cols-.5),h+.022,z+(l-1)*.229)
  }))
}

function checkout({b,block}){
  const x=-1.45,z=-.15
  block(x,z,2,.95,floorY,1.035,'wood')
  b.box(oak,x,.524,z,1.9,.91,.89)
  for(let i=0;i<12;i++)b.box(i%2?honey:0xbe783f,x-.8525+i*.155,.535,.298,.143,.68,.031)
  for(const h of [.158,.911])b.box(walnut,x,h,z,1.955,.078,.923)
  b.box(marble,x,.988,z,2,.094,.95)
  b.box(brass,x,.949,.325,2,.019,.011)
  // Register to Ahmet's right in the customer's view. Keep the sightline open.
  b.box(0x344341,-.91,1.11,-.137,.485,.15,.416)
  b.box(0xeee0bf,-.91,1.193,-.133,.468,.074,.408,-.12)
  b.box(walnut,-.91,1.278,.019,.416,.19,.078,.22)
  b.box(0x285753,-.91,1.28,.06,.353,.128,.013,.22)
  for(let i=0;i<4;i++)b.box(0xa4edbb,-.82-i*.043,1.282,.069,.021,.057,.008,.22)
  b.box(0x3f3023,-1.056,1.234,-.146,.133,.019,.022)
  b.box(linen,-1.056,1.28,-.15,.116,.104,.009,-.25)
  for(let i=0;i<5;i++)for(let j=0;j<4;j++)
    b.box(i===4?red:walnut,-.958+i*.052,1.24-j*.006,-.086-j*.05,.042,.021,.037,-.12)
  block(-.91,-.137,.485,.416,1.035,1.38,'wood')
  b.cyl(0x36635d,-2.105,1.076,.008,.187,.082)
  b.cyl(brass,-2.105,1.19,.008,.065,.2)
  b.cyl(brass,-2.105,1.19,.095,.107,.081,halfPi)
  b.cyl(linen,-2.105,1.19,.138,.089,.008,halfPi)
  b.beam(V(-2.105,1.19,.146),V(-2.153,1.239,.146),.007,red)
  b.add(new T.CylinderGeometry(.217,.108,.058,16),brass,-2.105,1.329,.008)
  block(-2.105,.008,.43,.43,1.035,1.36,'wood')
  b.cyl(0xc89356,-1.525,1.122,.077,.087,.428,0,0,halfPi)
  b.box(0xe1b478,-1.525,1.039,.191,.427,.008,.215)
}

function cart({b,glass,stock,block}){
  const x=2.75,z=4.25,scarlet=0xbd2821
  b.box(scarlet,x,.666,z,1.54,.45,.72)
  b.box(linen,x,.672,z+.36,1.41,.306,.024)
  b.box(scarlet,x,.672,z+.38,1.335,.238,.026)
  for(const h of [.46,.89,1.533])b.box(brass,x,h,z,1.58,.045,.766)
  for(const s of [-1,1]){
    const v=z+s*.423
    for(const t of [-1,1]){
      b.box(scarlet,x+s*.741,1.207,z+t*.341,.052,.64,.052)
      b.cyl(walnut,x+t*.513,.28,v,.06,.118,halfPi)
      b.add(new T.TorusGeometry(.253,.027,6,24),0x413129,x+t*.513,.28,v)
      for(let i=0;i<8;i++)b.box(brass,x+t*.513,.28,v,.502,.017,.018,0,0,i*Math.PI/8)
      b.cyl(scarlet,x+t*.513,.28,v+s*.063,.045,.018,halfPi)
    }
    glass.box(0xdff4ff,x,1.204,z+s*.344,1.45,.61,.012)
    glass.box(0xdff4ff,x+s*.745,1.204,z,.012,.61,.68)
    b.beam(V(x+.66,.7,z+s*.27),V(x+1.125,.94,z+s*.27),.032,scarlet)
  }
  b.cyl(oak,x+1.125,.94,z,.047,.637,halfPi)
  b.box(scarlet,x,1.576,z,1.704,.064,.885)
  for(let i=-4;i<=4;i++){
    const u=x+i*.187
    b.box(i%2?linen:scarlet,u,1.62,z,.187,.03,.875)
    b.box(i%2?linen:scarlet,u,1.553,z+.443,.187,.134,.025)
  }
  for(let i=-2;i<=2;i++)for(let j=-1;j<=1;j++)
    simitStack(stock,x+i*.275,.913,z+j*.214,9+(i+j+3)%4)
  block(x,z,1.58,.77,.44,1.54,'wood')
  block(x,z,1.704,.885,1.54,1.635,'wood')
  for(const s of [-1,1])for(const t of [-1,1])block(x+s*.513,z+t*.423,.56,.06,0,.56,'wood')
  block(x+.96,z,.435,.635,.724,.99,'wood')
}

// Keep one draw per product. Each pickup has a small world-space hit box,
// so the reticle can also land in the hole of a simit or between cake toppings.
function displays(root){
  const batches=new Map(),items=[],waiting=new Set()
  const pose=new T.Object3D(),hidden=new T.Matrix4().makeScale(0,0,0)
  const display=new T.Group(),lod=new T.LOD()
  lod.addLevel(display,0)
  lod.addLevel(new T.Group(),26,.1)
  root.add(lod)
  const warm=finish.clone()
  warm.emissive.setHex(0xffad44)
  const focus=new T.Mesh(oval,warm)
  focus.visible=false
  focus.castShadow=focus.receiveShadow=true
  display.add(focus)
  let selected=null,time=0

  // Only the top ring in a stack exposes its sesame-covered face.
  const stackedRing=new T.TorusGeometry(.078,.022,6,16).rotateX(halfPi)
  const stack=kit()
  stack.add(stackedRing,BAKERY_PRODUCTS.simit.color,0,0,0,1,2/Math.sqrt(3),1)
  const stackGeometry=stack.mesh().geometry
  stackGeometry.computeBoundingBox()
  function stock(code,x,base,z,yaw=0,tilt=0,pickable=true){
    const key=pickable?code:'stack'
    if(!batches.has(key)){
      const geometry=pickable?buildBakeryItemMesh(code,true).geometry:stackGeometry
      batches.set(key,{code,geometry,matrices:[]})
    }
    const batch=batches.get(key),index=batch.matrices.length
    pose.rotation.set(tilt,yaw,0,'YXZ')
    pose.position.set(x,base-batch.geometry.boundingBox.min.y,z)
    pose.updateMatrix()
    const matrix=pose.matrix.clone()
    batch.matrices.push(matrix)
    if(!pickable)return
    const box=batch.geometry.boundingBox.clone().applyMatrix4(matrix).translate(root.position)
    box.expandByScalar(.012)
    items.push({code,batch,index,matrix,box,worldPos:pose.position.clone().add(root.position),available:true})
  }
  function bake(){
    for(const batch of batches.values()){
      const mesh=new T.InstancedMesh(batch.geometry,finish,batch.matrices.length)
      mesh.name=BAKERY_PRODUCTS[batch.code].name
      mesh.receiveShadow=true
      batch.matrices.forEach((m,i)=>mesh.setMatrixAt(i,m))
      mesh.computeBoundingSphere()
      batch.mesh=mesh
      display.add(mesh)
    }
  }
  function show(slot,visible){
    const mesh=slot.batch.mesh
    mesh.setMatrixAt(slot.index,visible?slot.matrix:hidden)
    mesh.instanceMatrix.needsUpdate=true
  }
  function pulse(){
    const wave=Math.sin(5*time)
    focus.scale.setScalar(1.12+.015*wave)
    warm.emissiveIntensity=.28+.06*wave
  }
  function select(slot){
    if(slot===selected)return
    if(selected)show(selected,true)
    selected=slot
    focus.visible=!!slot
    if(slot){
      show(slot,false)
      focus.geometry=slot.batch.geometry
      slot.matrix.decompose(focus.position,focus.quaternion,focus.scale)
      pulse()
    }
  }

  const barriers=[],ray=new T.Raycaster(),center=new T.Vector2(),point=V(),eye=V()
  function aim(camera){
    let hit=null
    if(camera&&camera.getWorldPosition(eye).distanceToSquared(root.position)<=64){
      ray.setFromCamera(center,camera)
      let nearest=3.2
      for(const item of items){
        if(!item.available||!ray.ray.intersectBox(item.box,point))continue
        const d=point.distanceTo(ray.ray.origin)
        if(d<=nearest){
          nearest=d
          hit=item
        }
      }
      if(hit){
        // The case and cart glass allow service. Shop walls and doors do not.
        ray.far=nearest
        const door=doors.find(d=>d.x===root.position.x&&d.z===root.position.z+3.06)
        if(ray.intersectObjects(barriers,false).length||(door&&ray.intersectObjects(door.leaves,true).length))hit=null
      }
    }
    select(hit)
    if(!hit)return null
    const {code,name}=BAKERY_PRODUCTS[hit.code]
    return {code,id:'bakery:'+code,name,label:name+' al'}
  }
  function take(){
    if(!selected)return null
    const slot=selected
    selected=null
    focus.visible=false
    slot.available=false
    slot.ready=time+1.8
    waiting.add(slot)
    return {id:'bakery:'+slot.code,category:'bakery',...BAKERY_PRODUCTS[slot.code]}
  }
  function pickByCode(code){
    const slot=items.find(item=>item.available&&item.code===code)
    if(!slot)return null
    select(slot)
    return take()
  }
  function update(t){
    time=t
    for(const slot of waiting){
      if(t<slot.ready)continue
      show(slot,true)
      slot.available=true
      waiting.delete(slot)
    }
    if(selected)pulse()
  }
  function getItems(){
    return items.map(({code,worldPos,available})=>({
      code,id:'bakery:'+code,name:BAKERY_PRODUCTS[code].name,worldPos:{...worldPos},available
    }))
  }
  return {stock,bake,barriers,aim,take,pickByCode,update,getItems}
}

export function buildAhmekBakery(scene,x,y,z){
  const root=new T.Group()
  root.name='Ahmek'
  root.position.set(x,y,z)
  const b=kit(),windows=kit(),glass=kit()
  const {stock,bake,barriers,aim,take,pickByCode,update,getItems}=displays(root)
  const block=(dx,dz,w,d,low,high,kind,walkable=true)=>
    solid(x+dx,z+dz,w,d,y+low,y+high,false,kind,walkable)
  const round=(dx,dz,r,low,high,kind)=>solidCyl(x+dx,z+dz,r,y+low,y+high,kind)
  const shop={root,b,windows,glass,block,round,stock}
  platform(x,z,8.4,6.4,y+floorY,'wood')
  shell(shop)
  const flicker=oven(shop),sway=lamps(root)
  racks(shop)
  showcase(shop)
  checkout(shop)
  cart(shop)
  bake()
  const structure=b.mesh()
  root.add(structure)
  function glazing(parts,opacity){
    const mesh=parts.mesh()
    mesh.material=new T.MeshStandardMaterial({
      vertexColors:true,transparent:true,opacity,roughness:.18,depthWrite:false,side:T.DoubleSide
    })
    mesh.castShadow=mesh.receiveShadow=false
    root.add(mesh)
    return mesh
  }
  const panes=glazing(windows,.28)
  panes.renderOrder=2
  glazing(glass,.22).renderOrder=1
  barriers.push(structure,panes)
  scene.add(root)
  root.updateMatrixWorld(true)
  scene.userData.staticMeshes?.push({mesh:root,x,z,r:7})
  return {
    aim,take,getItems,pickByCode,
    getCenter:()=>({x,y,z}),
    getAhmetSpot:()=>({dx:-1.55,dy:.069,dz:-1.08,yaw:.08}),
    update(t){
      flicker(t)
      sway(t)
      update(t)
    }
  }
}
