// Common gravity-wave spectrum for buoyancy and vertex displacement.
// Each row is amplitude (m), wave vector (rad/m) and initial phase.
export const weather={rain:0,gale:0,mist:0,cover:0,flash:0}
const modes=[
 [.365,.101,.089,1.17],[.21,.18,.035,3.8],[.146,-.071,.254,.7],
 [.095,.332,.229,2.15],[.071,.52,-.16,5.74],[.045,.704,.435,3.35],
 [.027,-.23,.99,4.2],[.017,1.49,.17,1.53]
].map(([a,x,z,p])=>[a,x,z,p,Math.sqrt(9.81*Math.hypot(x,z))])
// Wind sea and oblique swell. Each tuple gives amplitude, wavelength and
// bearing from +Z. Nearby frequencies beat into travelling short-crested groups.
const storm=[
 [.32,41,-46],[.33,34,31],[.31,29,72],[.34,25.3,-24],
 [.36,22.8,12],[.32,21.4,53],[.35,19.6,-59],[.36,18.2,28],
 [.32,16.8,87],[.31,15.7,-9],[.29,14.1,42],[.26,13.4,-38],
 [.24,12.3,61],[.22,11.1,6],[.18,10.4,-75],[.16,9.2,35],
 [.13,8.1,113],[.105,7.4,-16],[.09,6.3,56],[.065,5.6,-104]
].map(([amp,length,angle],i)=>{
 const k=2*Math.PI/length,d=angle*Math.PI/180
 return [Number((amp*(.46+.32*length/41)).toFixed(5)),k*Math.sin(d),k*Math.cos(d),(i*2.39996+i*i*.917)%6.283185,Math.sqrt(9.81*k),k]
})
// Reuse the moving shore texture for swimmers, floats and spray.
let shelf
export function setShelf(data,center){shelf={data,center}}
export function height(x,z,t){
 const dx=x+50,dz=z+42
 const shelter=1-960/(1600+dx*dx+dz*dz)
 let h=0
 for(let i=0;i<modes.length;i++){
   const m=modes[i],s=Math.sin(m[1]*x+m[2]*z+m[3]-m[4]*t)
   h+=m[0]*(s+.24*(s*s-.5))
 }
 const {gale,rain,mist}=weather
 h*=shelter*(1+.38*rain+.10*gale-.68*mist)
 if(gale>0){
   let wind=0
   for(let i=0;i<storm.length;i++){
     const m=storm[i]
     wind+=m[0]*Math.sin(m[1]*x+m[2]*z+m[3]-m[4]*t)
   }
   // Round overlapping waves smoothly, including the long swell.
   h+=gale*wind
   h/=Math.sqrt(1+.23*gale*h*h)
 }
 if(!shelf)return h
 const {center,data}=shelf
 const u=(x-center.x)*2+1023.5,v=(z-center.y)*2+1023.5
 if(u<0||v<0||u>=2047||v>=2047)return h
 const i=Math.floor(u),j=Math.floor(v),off=(i+2048*j)*4
 if(!data[off]&&!data[off+4]&&!data[off+8192]&&!data[off+8196])return h
 const fx=u-i,fy=v-j
 const sample=k=>((1-fx)*data[off+k]+fx*data[off+k+4])*(1-fy)+((1-fx)*data[off+k+8192]+fx*data[off+k+8196])*fy
 const gap=20.4-sample(0)*.1
 const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
 const front=Math.sin(.88*gap+1.62*t+.48*Math.sin(x*.28+z*.11))
 const surf=smooth((gap+2)/2.4)*(1-smooth((gap-3)/8))
 return h*(1-(.31+.42*gale)*smooth((sample(2)/255-.7)/.3))+surf*(1+.6*gale)*(.245*front+.115*smooth((front-.47)/.53))
}
export const waveCode=`
vec3 swell(vec2 p,float t,out float compression){
 vec2 harbor=p+vec2(50.,42.);
 float shelter=1.-960./(1600.+dot(harbor,harbor));
 vec3 h=vec3(0.);
 float s,a;
 ${modes.map(([amp,x,z,phase,w])=>`
 a=dot(p,vec2(${x},${z}))+${phase}-t*${w.toFixed(7)};
 s=sin(a);
 h+=${amp}*vec3(s+.24*(s*s-.5),vec2(${x},${z})*cos(a)*(1.+.48*s));`).join('\n')}
 h*=shelter*(1.+.38*weather.x+.10*weather.y-.68*weather.z);
 compression=0.;
 if(weather.y>.001){
   vec3 wind=vec3(0.);
   float range=length(cameraPosition.xz-p);
   float weight;
   ${storm.map(([amp,x,z,phase,w,k])=>`
   a=dot(p,vec2(${x.toFixed(8)},${z.toFixed(8)}))+${phase.toFixed(7)}-t*${w.toFixed(7)};
   weight=${amp}*(1.-smoothstep(${(42/k).toFixed(2)},${(90/k).toFixed(2)},range));
   s=weight*sin(a);
   wind+=vec3(s,weight*cos(a)*vec2(${x.toFixed(8)},${z.toFixed(8)}));
   compression+=s*${k.toFixed(7)};`).join('\n')}
   h+=weather.y*wind;
   float scale=inversesqrt(1.+.23*weather.y*h.x*h.x);
   h.yz*=scale*scale*scale;
   h.x*=scale;
 }
 return h;
}`

