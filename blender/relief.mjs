import fs from 'node:fs'
import {build} from 'esbuild'
const code=await build({entryPoints:['world.js'],format:'iife',globalName:'api',write:false,bundle:true,plugins:[{name:'coast',setup(b){b.onLoad({filter:/world\.js$/},a=>({contents:'export {surfaceAt} from '+JSON.stringify('./terrain.js')+';'+fs.readFileSync(a.path,'utf8').replace('port(b,obstacles)','port(b,obstacles);scene.add(b.mesh());return').replace('  waterfront(scene)','  return')}))}}]})
const api=Function(code.outputFiles[0].text+';return api')()
const shapes=[]
api.createWorld({add(...items){shapes.push(...items)}})
const out=[]
for(const o of [shapes[0],shapes[1],shapes.at(-1)]){
 const {position,color}=o.geometry.attributes
 out.push([position,color].map(a=>Buffer.from(a.array.buffer).toString('base64')))
}
fs.writeFileSync('blender/coast.json',JSON.stringify(out))

const grid=Array.from({length:101},(_,i)=>Array.from({length:101},(_,j)=>+api.surfaceAt(j-105,i-157).toFixed(3)))
fs.writeFileSync('blender/relief.json',JSON.stringify(grid))
for(let z=-145;z<=-73;z+=4)console.log(z,grid[z+157].filter((_,j)=>j>=15&&j<=95&&(j-15)%4===0).map(v=>v<0?' ':Math.round(v)).join(' '))
