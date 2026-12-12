const core=require('../../modular-core');
module.exports=()=>{
 const e=new core.PickupStudyEnsemble({seed:42,tone:121,now:0});
 for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length:'long',now:0});
 e.join('d',{role:'drummer',seed:91,length:'long',level:1,now:0});
 for(let i=0;i<2600;i++)e.plan(i/5);
 const s=core.validateScore(e.snapshot(520)),events=s.events.filter(x=>x.time>=314&&x.time<326),origin=events[0].time;
 return {...s,events:events.map(x=>({...x,time:x.time-origin}))};
};
