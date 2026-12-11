const core=require('../../modular-core');
module.exports=(version=39)=>{
 const events=[],add=(time,performer,seed,note)=>events.push({time,performer,seed,notes:[note]});
 const tone=(time,semi,voiceId,performer,seed,bass=false)=>{
  const freq=121*2**(semi/12),duration=6,dub=core.dubTone(seed,freq,duration,bass);
  add(time,performer,seed,{kind:bass?'bass':'bell',freq,duration,volume:bass?.08:.035,
   tension:0,instability:0,voiceId,dub,production:{panStart:bass?0:-.3,panEnd:bass?0:-.27,brightness:.5,roomSend:.5}});
 };
 [12,16,23,31].forEach((n,i)=>tone(0,n,'v'+(i+1),'p'+i,20+i));tone(0,-12,'v5','p0',24,true);
 tone(1.2,12,'v1','p0',29);
 add(6,'p0',0,{kind:'voice-damp',duration:1.5,targets:['v5'],cutoff:280});tone(7.52,-15,'v6','p0',30,true);
 add(10,'p1',0,{kind:'voice-damp',duration:2,targets:['v2','v3'],cutoff:280});
 tone(12.02,17,'v7','p1',31);tone(12.02,21,'v8','p2',32);
 add(.75,'d',81,{kind:'hat',bpm:94,duration:.2,velocity:.9,accentGain:1,open:true,choke:.012,pan:.2,cutoff:12000});
 add(.85,'d',82,{kind:'hat',bpm:94,duration:.05,velocity:.2,accentGain:1,open:false,choke:.012,pan:.2,cutoff:10000});
 add(1,'d',83,{kind:'kick',bpm:94,duration:.42,velocity:.58,open:false,choke:.012,pan:0,cutoff:140});
 add(1.2,'d',0,{kind:'kit-stop',duration:.005});
 events.sort((a,b)=>a.time-b.time);
 if(version===40)for(const e of events){
  const level=e.time<.75?0:e.time<1.2?1-Math.exp(-(e.time-.75)/12):
    (1-Math.exp(-.45/12))*Math.exp(-(e.time-1.2)/18);
  e.spectralMotion={seed:42,clock:e.time,level,target:e.time>=.75&&e.time<1.2?1:0};
 }
 return core.validateScore({format:'open-modular',version,seed:42,tone:121,masterBpm:94,events});
};
