// Local z runs aft. Collision stations measure distance forward from the origin.
export const vessels={
  fishing:{
    id:'fishing',name:'Balıkçı Teknesi',length:11.6,beam:4.4,
    spawn:{x:-50,z:-29.32,yaw:Math.PI},
    stations:[-3.55,0,3.66],landRadius:2.35,pierRadius:2.25,
    probe:4,lateral:1.7,response:1,pitchLimit:.27,heelLimit:.31,
    bridge:[2.91,3.84],follow:23,overhead:39,boomY:2.32,targetY:4.43,
    deckY:1.766,embarkZ:4.13,boardingRange:8.2,
    lamp:[3.98,2.77,6,6],wash:[3.37,2.92,3.51],washStart:2,
    rails:[[-4.7,1.06],[-2,1.87],[1.9,1.87],[3.55,1.87],[4.95,1.87]],
    sprayWidth:1.94,sprayEnd:5.3,
    wake:{bowZ:-3.4,sternZ:4.8,bowX:1.73,sternWidth:3.85}
  },
  market:{
    id:'market',name:'Denizcik Marketçik Gemicik',length:34,beam:9.2,
    spawn:{x:-50,z:-12,yaw:Math.PI},
    stations:[-13.5,-9,-4.5,0,4.5,9,13.5],landRadius:4.6,pierRadius:4.6,
    probe:12.5,lateral:3.8,response:.57,pitchLimit:.12,heelLimit:.15,
    bridge:[7.35,6.53],follow:56,overhead:84,boomY:5,targetY:5.1,
    deckY:1.55,embarkZ:15.28,boardingRange:3.5,
    platform:{front:9.55,end:16.84,halfWidth:3.73,stairsEnd:13.85,aisle:2.43},
    lamp:[4.09,11.25,11,16],wash:[7.95,5.55,14.03],washStart:11.2,
    rails:[[-13,2.86],[-8,4.18],[0,4.4],[8,4.4],[12,4.22],[16.28,4.05]],
    sprayWidth:4.35,sprayEnd:16.95,
    wake:{bowZ:-11.75,sternZ:16.55,bowX:3.38,sternWidth:8.28}
  }
}
