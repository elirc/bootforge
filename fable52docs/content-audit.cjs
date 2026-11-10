const fs=require('fs');const path=require('path');
const dir='content/build';const courses=fs.readdirSync(dir).filter(f=>f.endsWith('.json')).map(f=>JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'))).sort((a,b)=>a.order-b.order);
let ex=[],lessons=[];
for(const c of courses)for(const m of c.modules)for(const l of m.lessons){lessons.push({c:c.id,m:m.id,l:l.id,n:l.exercises.length,words:l.explanation.split(/\s+/).length,hasViz:/~~~viz/.test(l.explanation)});for(const e of l.exercises)ex.push({...e,c:c.id,m:m.id,l:l.id,track:c.track,order:c.order});}
console.log('courses',courses.length,'lessons',lessons.length,'ex',ex.length);
const q=(a,p)=>{a=[...a].sort((x,y)=>x-y);return a[Math.floor(p*(a.length-1))]};
const nonlab=lessons.filter(l=>l.m!=='practice-lab');
console.log('ex/lesson (non-lab) p10/50/90/max',q(nonlab.map(l=>l.n),.1),q(nonlab.map(l=>l.n),.5),q(nonlab.map(l=>l.n),.9),Math.max(...nonlab.map(l=>l.n)));
console.log('lesson words p10/50/90',q(nonlab.map(l=>l.words),.1),q(nonlab.map(l=>l.words),.5),q(nonlab.map(l=>l.words),.9));
console.log('lab lessons',lessons.length-nonlab.length,'lab ex',ex.filter(e=>e.m==='practice-lab').length);
console.log('lessons with viz',lessons.filter(l=>l.hasViz).length,'ex with viz',ex.filter(e=>/~~~viz/.test(e.prompt+(e.explanation||''))).length);
const by=(k)=>{const o={};for(const e of ex){const v=typeof k==='function'?k(e):e[k];o[v]=(o[v]||0)+1}return o};
console.log('type',by('type'));console.log('diff',by('difficulty'));console.log('lang',by(e=>e.type==='code'?e.language:'-'));console.log('format',by(e=>e.format||'-'));
// titles
const t=by(e=>e.title);console.log('top titles',Object.entries(t).sort((a,b)=>b[1]-a[1]).slice(0,12));
console.log('distinct titles',Object.keys(t).length);
// xp
console.log('total xp',ex.reduce((s,e)=>s+e.xp,0),'xp by diff',[1,2,3].map(d=>{const a=ex.filter(e=>e.difficulty===d).map(e=>e.xp);return d+':'+q(a,.5)}));
// quiz longest tell
const qz=ex.filter(e=>e.type==='quiz');let longest=0,pos0=0;for(const e of qz){const L=e.options.map(o=>o.length);const mx=Math.max(...L);if(L[e.answerIndex]===mx&&L.filter(x=>x===mx).length===1)longest++;if(e.answerIndex===0)pos0++}
console.log('quiz',qz.length,'correct strictly longest',longest,(longest/qz.length*100).toFixed(0)+'%','avg options',(qz.reduce((s,e)=>s+e.options.length,0)/qz.length).toFixed(2));
// per-course longest tell worst
const pc={};for(const e of qz){const L=e.options.map(o=>o.length);const mx=Math.max(...L);pc[e.c]=pc[e.c]||[0,0];pc[e.c][1]++;if(L[e.answerIndex]===mx&&L.filter(x=>x===mx).length===1)pc[e.c][0]++}
console.log('worst longest-tell courses',Object.entries(pc).map(([c,[a,b]])=>[c,a,b,Math.round(a/b*100)]).sort((a,b)=>b[3]-a[3]).slice(0,15).map(x=>x.join(' ')).join(' | '));
// code exercise prompt length & tests count & solution length
const code=ex.filter(e=>e.type==='code');
console.log('code tests p10/50/90',q(code.map(e=>e.tests.length),.1),q(code.map(e=>e.tests.length),.5),q(code.map(e=>e.tests.length),.9));
console.log('solution lines p10/50/90/max',q(code.map(e=>e.solution.split('\n').length),.1),q(code.map(e=>e.solution.split('\n').length),.5),q(code.map(e=>e.solution.split('\n').length),.9),Math.max(...code.map(e=>e.solution.split('\n').length)));
console.log('starter empty-stub share',(code.filter(e=>/your code here/.test(e.starter||'')).length/code.length*100).toFixed(0)+'%');
console.log('hints count',by(e=>(e.hints||[]).length));
// duplicate prompts
const pr=by(e=>e.prompt.trim().slice(0,200));console.log('dup prompt groups',Object.values(pr).filter(n=>n>1).length,'ex in dup groups',Object.values(pr).filter(n=>n>1).reduce((a,b)=>a+b,0));
// tracks
const tr={};for(const c of courses){const k=c.track||'(none)';tr[k]=tr[k]||{n:0,ex:0};tr[k].n++;tr[k].ex+=c.modules.flatMap(m=>m.lessons.flatMap(l=>l.exercises)).length}
console.log(tr);
// prerequisites field?
console.log('course keys',Object.keys(courses[0]),'lesson keys',Object.keys(courses[0].modules[0].lessons[0]),'ex keys',[...new Set(ex.flatMap(e=>Object.keys(e)))].join(','));
// exercises referencing earlier exports ("GIVEN")
console.log('code ex mentioning multi-file/import',code.filter(e=>/^import /m.test(e.starter||'')).length);
console.log('code ex using node:sqlite',code.filter(e=>/node:sqlite/.test((e.starter||'')+e.solution+JSON.stringify(e.tests))).length);
console.log('jsx/tsx anywhere in code ex',code.filter(e=>/<[A-Z][A-Za-z]*[ \/>]/.test(e.solution)&&/return \(/.test(e.solution)).length);
