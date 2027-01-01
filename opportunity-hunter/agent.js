const https = require('https');

const TERMS = ['customer support','technical support','it support','operations','web developer','frontend','html','junior developer','video editor','video editing','thumbnail','content creator'];
const SKILLS = ['bca','html','css','javascript','c','c++','ms office','communication','photoshop','video editing'];
const LOCATIONS = ['gurugram','gurgaon','delhi','noida','india','remote'];

function getJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {headers:{'user-agent':'AbhiOpportunityHunter/1.0','accept':'application/json'}}, res => {
      let body=''; res.on('data',c=>body+=c); res.on('end',()=> {
        if(res.statusCode<200||res.statusCode>=300) return reject(new Error('Source returned HTTP '+res.statusCode));
        try { resolve(JSON.parse(body)); } catch(e) { reject(e); }
      });
    });
    req.setTimeout(15000,()=>req.destroy(new Error('Source timeout')));
    req.on('error',reject);
  });
}
function score(j) {
  const title=(j.title||'').toLowerCase(), desc=(j.description||'').replace(/<[^>]*>/g,' ').toLowerCase(), loc=(j.location||'').toLowerCase();
  let s=0, reasons=[];
  for(const t of TERMS) if(title.includes(t)){s+=18;reasons.push('Role matches '+t);break;}
  for(const l of LOCATIONS) if(loc.includes(l)||desc.includes(l)){s+=10;reasons.push('India/remote location signal');break;}
  for(const k of SKILLS) if(desc.includes(k)){s+=4; if(reasons.length<4)reasons.push('Mentions '+k);}
  if(/fresher|entry.level|junior|associate|trainee|0.1 year|no experience/.test(title+' '+desc)){s+=15;reasons.push('Early-career wording');}
  if(/senior|lead|principal|manager|8+ years|5+ years/.test(title+' '+desc))s-=25;
  if(/paid|salary|stipend/.test(desc))s+=4;
  return {score:Math.max(0,Math.min(100,s)),reasons};
}
async function runResearch() {
  const results=[], errors=[];
  const sources=[
    ['Arbeitnow','https://www.arbeitnow.com/api/job-board-api'],
    ['Remotive','https://remotive.com/api/remote-jobs?limit=100']
  ];
  for(const [source,url] of sources) {
    try {
      const data=await getJson(url);
      const rows=source==='Arbeitnow'?(data.data||[]):(data.jobs||[]);
      for(const x of rows) {
        const item={title:x.title||'',company:x.company_name||x.company||'',location:x.location||'Remote',url:x.url||x.job_url||'',description:x.description||x.job_type||'',source,postedAt:x.created_at||x.publication_date||null};
        const ranked=score(item);
        if(ranked.score>=18 && item.url) results.push({...item,...ranked,type:'job',status:'Found'});
      }
    } catch(e) { errors.push(source+': '+e.message); }
  }
  const unique=[...new Map(results.map(x=>[x.url,x])).values()].sort((a,b)=>b.score-a.score);
  return {checkedAt:new Date().toISOString(),sources: sources.map(x=>x[0]),found:unique.length,results:unique.slice(0,60),errors,note:'Public job-board APIs only. This run does not apply, email employers, or access login-only listings.'};
}
module.exports={runResearch};
