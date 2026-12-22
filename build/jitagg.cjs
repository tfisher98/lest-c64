const L=require('fs').readFileSync(process.argv[2],'utf8').trim().split('\n');
const D={};for(const l of L){const m=l.match(/^(\d+) E8 bit up to ([^\s,]+).*?HFOFF (-?\d+)\s.*returns\s+(\d+).*mean\|err\| ([\d.]+)/);if(!m)continue;const[,s,bl,off,r,me]=m;(D[off+' '+bl]??={})[s]={r:+r,e:+me};}
const seeds=Object.keys(D[Object.keys(D)[0]]);
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length,sd=a=>{const m=mean(a);return Math.sqrt(mean(a.map(v=>(v-m)**2)))};
console.log('seeds',seeds.length);
for(const off of ['-1','0','1']){const base=D[off+' none'];
 for(const bl of ['none','4','8','99']){const d=D[off+' '+bl];const rs=seeds.map(s=>d[s].r),es=seeds.map(s=>d[s].e);
  const df=seeds.map(s=>d[s].r-base[s].r);
  console.log('HFOFF',off.padStart(2),'bit',bl.padEnd(4),'returns mean',mean(rs).toFixed(0),'sd',sd(rs).toFixed(0),' mean|err|',mean(es).toFixed(4),'  vs none: diff',mean(df).toFixed(0),'+-',(sd(df)/Math.sqrt(df.length)).toFixed(0),' fewer returns in',df.filter(x=>x<0).length,'/ more in',df.filter(x=>x>0).length);}}
