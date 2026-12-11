const core=require('../../modular-core');
module.exports=()=>{
 const e=new core.GentleBellStudyEnsemble({seed:42,tone:121,now:0});
 for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length:'long',now:0});
 e.join('d',{role:'drummer',seed:91,length:'long',level:1,now:0});
 for(let i=0;i<2300;i++)e.plan(i/5);
 const s=core.validateScore(e.snapshot(460));
 const events=s.events.filter(x=>x.time>=400&&x.time<420),origin=events[0].time;
 return {...s,events:events.map(x=>({...x,time:x.time-origin}))};
};
