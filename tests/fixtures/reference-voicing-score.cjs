const core=require('../../modular-core');
module.exports=()=>{
 const e=new core.ReferenceVoicingStudyEnsemble({seed:0,tone:121,now:0});
 for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length:'short',now:0});
 e.join('d',{role:'drummer',seed:91,length:'short',level:1,now:0});
 for(let i=0;i<200;i++)e.plan(i/5);
 return core.validateScore(e.snapshot(40));
};
