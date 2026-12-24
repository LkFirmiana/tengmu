const fs = require('fs');
const vm = require('vm');

const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');
const repoTasks = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tasks', 'tasks.json'), 'utf8')).tasks;
const scripts = Array.from(html.matchAll(/<script>\s*([\s\S]*?)<\/script>/g), m=>m[1]);
if(!scripts[0]?.startsWith('"use strict";')) throw new Error('找不到主脚本');

/* ---------- 假 DOM ---------- */
function ctxProxy(){
  const target = {
    measureText: ()=>({width:10}),
    createRadialGradient: ()=>({addColorStop(){}}),
    createLinearGradient: ()=>({addColorStop(){}}),
    getImageData: ()=>({data:[]}),
  };
  return new Proxy(target, {
    get(t, k){ if(k in t) return t[k]; return ()=>{}; },
    set(t,k,v){ t[k]=v; return true; }
  });
}
function makeEl(id){
  const el = {
    id, style:{}, dataset:{}, hidden:false, value:'', textContent:'', innerHTML:'',
    title:'', options:[], children:[], parentNode:{insertBefore(){}}, offsetWidth:0, offsetTop:0,
    clientWidth:640, clientHeight:300, width:640, height:300, checked:false, disabled:false,
    classList:{add(){},remove(){},toggle(){},contains(){return false}},
    addEventListener(){}, removeEventListener(){}, appendChild(){}, insertAdjacentHTML(){},
    querySelectorAll(){return []}, querySelector(){return null}, closest(){return null}, scrollTo(){}, focus(){},
    getBoundingClientRect(){return {left:0,top:0,width:640,height:300}},
    getContext(){ return ctxProxy(); },
    setAttribute(){}, getAttribute(){return null}, remove(){}, click(){}
  };
  return el;
}
const els = {};
const document = {
  getElementById(id){ if(!els[id]) els[id] = makeEl(id); return els[id]; },
  querySelector(s){ return /^#[\w-]+$/.test(s) ? this.getElementById(s.slice(1)) : null; },
  querySelectorAll(){ return []; },
  createElement(){ return makeEl('tmp'); },
  addEventListener(){},
  body: makeEl('body'),
  documentElement: makeEl('html')
};
const store = {};
const sandbox = {
  document,
  devicePixelRatio:1, addEventListener(){},
  localStorage: { getItem:k=>(k in store?store[k]:null), setItem:(k,v)=>{store[k]=String(v);}, removeItem:k=>{delete store[k];} },
  requestAnimationFrame: fn=>setTimeout(()=>fn(Date.now()),0),
  cancelAnimationFrame: ()=>{},
  performance: { now: ()=>Date.now() },
  location: { href:'http://localhost/', hash:'', pathname:'/', search:'' },
  history: { replaceState(){} },
  navigator: { clipboard: { writeText: ()=>Promise.resolve() } },
  console, Math, Date, JSON, Number, String, Array, Object, Infinity, isFinite, parseFloat, parseInt,
  setTimeout, clearTimeout, setInterval:()=>0, clearInterval(){}, Blob: function(){ this.parts=[]; },
  TextEncoder: typeof TextEncoder !== 'undefined' ? TextEncoder : undefined,
  atob, btoa,
  URL: { createObjectURL: ()=>'blob:x', revokeObjectURL(){} },
  FileReader: function(){},
  prompt: ()=>null, alert: ()=>{},
  __zipOut: process.env.TM_ZIP_OUT || '',
  __writeFile: (p, u8)=>fs.writeFileSync(p, Buffer.from(u8))
};
// 经典脚本共享一个 window，后加载的节点扩展会替换内核的全局函数。
sandbox.window = sandbox;
vm.createContext(sandbox);
try{
  scripts.forEach((src,i)=>vm.runInContext(src, sandbox, {filename:'app-'+i+'.js'}));
}catch(e){
  console.error('RUNTIME ERROR:', e.message);
  console.error(e.stack.split('\n').slice(0,6).join('\n'));
  process.exit(2);
}
console.log('init OK');

/* ---------- 逻辑测试 ---------- */
const out = {};
const T = (name, fn)=>{ try{ out[name] = fn(); }catch(e){ out[name] = 'ERR: '+e.message; } };

T('computeFor_baseline', ()=>{
  const P = sandbox.clampFor('straight', {HB:460,DB:70,LA:130,W:90,H:90,Tw:46,Th:40,L:76,p:0,c:1.5,r:6,alpha:10});
  const c = sandbox.computeFor('straight','pine',P,1200,2.0,null);
  return {Fcap:+c.Fcap.toFixed(1), SF:+c.SF.toFixed(3), cost:+c.cost.toFixed(1), mins:+c.mins.toFixed(1), bad:c.badCount, warn:c.warnCount};
});
T('evaluate', ()=>{
  const P = {HB:460,DB:70,LA:130,W:90,H:90,Tw:46,Th:40,L:76,p:0,c:1.5,r:6,alpha:10};
  const e = sandbox.evaluate('straight','pine',P,1200,2.0,200);
  return {cap:+e.cap.toFixed(2), cost:+e.cost.toFixed(1), feasible:e.feasible, viol:+e.viol.toFixed(2)};
});
T('nsga2', ()=>{
  const cfg = {joint:'straight', mat:'pine', F:1200, req:2.0, Wmax:140, Hmax:140, costMax:200,
               pop:30, gens:20, seed:20261214, base:{HB:460,DB:70,LA:130,W:90,H:90,Tw:46,Th:40,L:76,p:0,c:1.5,r:6,alpha:10}};
  const t0 = Date.now();
  const r = sandbox.nsga2(cfg);
  return {ms: Date.now()-t0, pop:r.pop.length, front:r.front.length, hist:r.history.length,
          bestCost: r.front.length? +Math.min(...r.front.map(s=>s.obj[1])).toFixed(1):null,
          bestCap: r.front.length? +Math.max(...r.front.map(s=>s.obj[0])).toFixed(2):null};
});
T('ahp', ()=>{
  const r = sandbox.ahpWeights(5,5,1);
  return {w:r.w.map(v=>+v.toFixed(3)), CR:+r.CR.toFixed(4), ok:r.ok};
});
T('runAgents', ()=>{
  const cfg = {text:'在 140×140 截面内做一个承重 1.2 kN 的横枨节点，希望成本尽量低，正面不见榫头。',
               joint:'auto', mat:'auto', F:1200, req:2.0, Wmax:140, Hmax:140, costMax:200,
               pop:30, gens:20, seed:20261214,
               base:{HB:460,DB:70,LA:130,W:90,H:90,Tw:46,Th:40,L:76,p:0,c:1.5,r:6,alpha:10}};
  const t0=Date.now();
  const res = sandbox.runAgents(cfg);
  return {
    ms: Date.now()-t0,
    flags: res.goal.flags,
    joints: res.goal.joints, mats: res.goal.mats,
    combos: res.combos.map(c=>c.key),
    front: res.front.length,
    log: res.log.length,
    best: res.best? {line: `${res.best.ev.joint}/${res.best.ev.mat}`, cap:+res.best.ev.cap.toFixed(2), cost:+res.best.ev.cost.toFixed(1), score:+res.best.score.toFixed(3)} : null,
    top5: res.ranked.slice(0,5).map(s=>({j:s.ev.joint, m:s.ev.mat, W:s.P.W, H:s.P.H, cap:+s.ev.cap.toFixed(2), cost:+s.ev.cost.toFixed(1), warn:s.ev.warn, score:+s.score.toFixed(3)}))
  };
});
T('reproducible', ()=>{
  const cfg = {joint:'straight', mat:'pine', F:1200, req:2.0, Wmax:140, Hmax:140, costMax:200,
               pop:20, gens:10, seed:42, base:{HB:460,DB:70,LA:130,W:90,H:90,Tw:46,Th:40,L:76,p:0,c:1.5,r:6,alpha:10}};
  const a = sandbox.nsga2(cfg), b = sandbox.nsga2(cfg);
  const sa = a.front.map(s=>s.obj.join(',')).join('|');
  const sb = b.front.map(s=>s.obj.join(',')).join('|');
  return sa===sb ? 'same' : 'DIFFERENT';
});
const CFG = {text:'在 140×140 截面内做一个承重 1.2 kN 的横枨节点，希望成本尽量低，正面不见榫头。',
             joint:'auto', mat:'auto', F:1200, req:2.0, Wmax:140, Hmax:140, costMax:200,
             pop:30, gens:20, seed:20261214,
             base:{HB:460,DB:70,LA:130,W:90,H:90,Tw:46,Th:40,L:76,p:0,c:1.5,r:6,alpha:10}};
T('hypervolume', ()=>{
  const res = sandbox.runAgents(CFG);
  const t0=Date.now();
  const hv = sandbox.hypervolume(res.front, 8000);
  return {ms:Date.now()-t0, front:res.front.length, hv:+hv.hv.toFixed(3), ratio:+(hv.ratio*100).toFixed(1)};
});
T('sensitivity', ()=>{
  const res = sandbox.runAgents(CFG);
  const rows = sandbox.sensitivityOf(res.best);
  return rows.map(r=>({k:r.k, base:r.base, capDown:+r.down.cap.toFixed(2), capUp:+r.up.cap.toFixed(2),
                      capSpan:+r.capSpan.toFixed(3), costSpan:+r.costSpan.toFixed(1), sfMin:+r.sfMin.toFixed(2)}));
});
T('compareCurrent', ()=>{
  const res = sandbox.runAgents(CFG);
  return sandbox.compareCurrent(res.best).map(r=>({n:r.n, cur:+r.a.toFixed(2), best:+r.b.toFixed(2), pct:+r.pct.toFixed(1), better:r.better}));
});
T('robust', ()=>{
  const rows = [0,1,2,3,4].map(i=>{
    const sd=(CFG.seed + i*104729)>>>0;
    const r=sandbox.runAgents(Object.assign({}, CFG, {seed:sd}));
    const w=sandbox.ahpWeights(r.goal.a12, r.goal.a13, r.goal.a23).w;
    const b=sandbox.scoreSolutions(r.front, w)[0]||null;
    return b? {seed:sd, front:r.front.length, key:b.ev.joint+'/'+b.ev.mat, W:b.P.W, H:b.P.H,
               cap:+b.ev.cap.toFixed(2), cost:+b.ev.cost.toFixed(1), score:+b.score.toFixed(3)} : {seed:sd, front:0, key:null};
  });
  return rows;
});
T('history', ()=>{
  return vm.runInContext(`(function(){
    const keep = JSON.stringify(state.params);
    const s0 = JSON.stringify(snapState());
    state.params.W = 120; state.params.Tw = 50;
    histCommit();
    const pushed = HIST.past.length;
    undo();
    const restored = JSON.stringify(snapState())===s0;
    redo();
    const redoW = state.params.W;
    state.params = JSON.parse(keep);
    return {pushed, restored, redoW};
  })()`, sandbox);
});
/* ---------- V4.0 新增模块（经 vm.runInContext 访问顶层 const / let） ---------- */
const CTX = `const P0={HB:460,DB:70,LA:130,W:90,H:90,Tw:46,Th:40,L:76,p:0,c:1.5,r:6,alpha:10};
const C0=computeFor('straight','pine',P0,1200,2.0);
const CFGD={text:'在 140×140 截面内做一个承重 1.2 kN 的横枨节点，希望成本尽量低，正面不见榫头。',
  joint:'auto', mat:'auto', F:1200, req:2.0, Wmax:140, Hmax:140, costMax:200,
  pop:30, gens:20, seed:20261214, base:P0};
const sigOf = r => r.front.map(s=>s.obj.join(',')).join('|');
`;
const run = code => vm.runInContext(`(function(){ ${CTX} ${code} })()`, sandbox);

T('v4_kano', ()=>run(`
  const goal = parseRequirement(CFGD);
  return goal.kano.map(k=>({id:k.id, name:k.name, cat:k.kano.cat, catName:k.kano.catName, mu:+k.kano.mu[k.kano.cat].toFixed(3), action:k.action, target:k.target}));
`));
T('v4_fuzzyKano', ()=>run(`
  const cases=[[2.5,0],[1,0],[4,0],[4,2],[2,2],[0,0],[0,2],[1,1],[2.5,2.5],[3.5,0.5]];
  return cases.map(([f,d])=>{ const k=fuzzyKano(f,d); return {f, d, cat:k.cat, mu:+k.mu[k.cat].toFixed(3)}; });
`));
T('v4_csp_heavy', ()=>run(`
  const cfg = Object.assign({}, CFGD, {joint:'straight', mat:'pine', F:9000, req:2.0});
  const hard = cspPropagate(cfg,false);
  const B0 = spaceBounds({Wmax:140,Hmax:140});
  const Bh = tightSpace(cfg,false,B0);
  return {feasible:hard.feasible, empty:hard.empty, iter:hard.iter, volume:+hard.volume.toFixed(4),
    B0:B0.map(b=>[+b[0].toFixed(3),+b[1].toFixed(3)]), Bh:Bh.map(b=>[+b[0].toFixed(3),+b[1].toFixed(3)]),
    tightened: JSON.stringify(Bh)!==JSON.stringify(B0)};
`));
T('v4_delivery_zip', ()=>run(`
  const res = runAgents(CFGD);
  ai.res = res; ai.cfg = CFGD; ai.front = res.front; ai.ahp = {a12:res.goal.a12, a13:res.goal.a13, a23:res.goal.a23}; ai.method='ahp';
  rerank();
  const list = deliverableList();
  const files = list.map(d=>d.bin?({name:d.name,data:d.bin()}):({name:d.name,text:d.text()}));
  const glb=files.find(f=>f.name.endsWith('.glb')); const glbOk=!!glb && new DataView(glb.data.buffer,glb.data.byteOffset,glb.data.byteLength).getUint32(0,true)===0x46546c67 && new DataView(glb.data.buffer,glb.data.byteOffset,glb.data.byteLength).getUint32(4,true)===2;
  files.push({name:'交付清单.json', text:JSON.stringify({app:'TengMuStudio', version:APP_VERSION, files:list.map(d=>d.name)}, null, 2)});
  const bytes = zipStore(files);
  if(typeof __writeFile === 'function' && __zipOut) __writeFile(__zipOut, bytes);
  return {files: files.map(f=>f.name), bytes: bytes.length, glbOk, written: !!__zipOut};
`));
T('v4_render_smoke', ()=>run(`
  const res = runAgents(CFGD);
  ai.res = res; ai.cfg = CFGD; ai.front = res.front; ai.ahp = {a12:res.goal.a12, a13:res.goal.a13, a23:res.goal.a23}; ai.method='ahp';
  rerank();
  ai.algoRows = compareAlgorithms(Object.assign({}, CFGD, {pop:12, gens:6}));
  const checks = {};
  const tryIt = (name, fn, boxId)=>{
    try{ fn(); const el = document.getElementById(boxId); checks[name] = {ok:true, len: el.innerHTML.length}; }
    catch(e){ checks[name] = {ok:false, err:e.message}; }
  };
  tryIt('kano', renderKano, 'kanoBox');
  tryIt('csp', renderCsp, 'cspBox');
  tryIt('mcdm', renderMcdm, 'mcdmBox');
  tryIt('algo', renderAlgoCompare, 'algoBox');
  tryIt('team', renderTeam, 'dualMap');
  tryIt('gates', renderGates, 'gateBox');
  tryIt('kanban', renderKanban, 'kanbanBox');
  tryIt('timeline', renderTimeline, 'timelineBox');
  tryIt('approve', renderApprove, 'approveBox');
  tryIt('audit', renderAudit, 'auditBox');
  tryIt('know', renderKnow, 'kbBox');
  tryIt('knowRisk', renderKnowRisk, 'kbRiskBox');
  tryIt('packs', renderPacks, 'packBox');
  tryIt('loop', renderLoop, 'loopChain');
  tryIt('loopDetail', renderLoop, 'loopDetail');
  tryIt('compliance', renderCompliance, 'complianceBox');
  tryIt('deliver', renderDeliver, 'deliverBox');
  tryIt('trace', renderTrace, 'traceBox');
  tryIt('switchTeam', ()=>switchTab('team'), 'dualMap');
  tryIt('switchKnow', ()=>switchTab('know'), 'kbBox');
  tryIt('switchLoop', ()=>switchTab('loop'), 'loopChain');
  tryIt('switchAi', ()=>switchTab('ai'), 'kanoBox');
  return checks;
`));
T('v4_csp_heavy_run', ()=>run(`
  const cfg = Object.assign({}, CFGD, {joint:'straight', mat:'pine', F:9000, req:2.0});
  const r = nsga2(cfg);
  const feas = r.pop.filter(s=>s.feasible).length;
  const best = r.nearest;
  return {feasibleInPop:feas, front:r.front.length, nearestViol:best?+best.viol.toFixed(3):null,
    nearestCap:best?+best.ev.cap.toFixed(2):null, need:+(cfg.F*cfg.req/1000).toFixed(2)};
`));
T('v4_csp', ()=>run(`
  const cfg = Object.assign({}, CFGD, {joint:'straight', mat:'pine'});
  const hard = cspPropagate(cfg,false), strict = cspPropagate(cfg,true);
  const B0 = spaceBounds({Wmax:140,Hmax:140});
  const Bh = tightSpace(cfg,false,B0), Bs = tightSpace(cfg,true,B0);
  const P = clampFor('straight', P0);
  const ev = cspEvaluate(hard.all, P);
  return {constraints:hard.all.length, glob:hard.glob.length, iterHard:hard.iter, iterStrict:strict.iter,
    feasibleHard:hard.feasible, feasibleStrict:strict.feasible,
    volumeHard:+hard.volume.toFixed(4), volumeStrict:+strict.volume.toFixed(4),
    B0:B0.map(b=>[+b[0].toFixed(3),+b[1].toFixed(3)]),
    Bh:Bh.map(b=>[+b[0].toFixed(3),+b[1].toFixed(3)]),
    Bs:Bs.map(b=>[+b[0].toFixed(3),+b[1].toFixed(3)]),
    sameHard: JSON.stringify(Bh)===JSON.stringify(B0), sameStrict: JSON.stringify(Bs)===JSON.stringify(B0),
    evals: ev.map(r=>({id:r.id, lv:r.lv, tight:r.tight}))};
`));
T('v4_sfla', ()=>run(`
  const cfg = Object.assign({}, CFGD, {joint:'straight', mat:'pine'});
  const t0=Date.now(); const a=sfla(cfg), b=sfla(cfg); const ms=Date.now()-t0;
  return {ms, front:a.front.length, evals:a.evals, feasible:a.front.every(s=>s.feasible), same: sigOf(a)===sigOf(b),
    bestCost:+Math.min(...a.front.map(s=>s.obj[1])).toFixed(1), bestCap:+Math.max(...a.front.map(s=>s.obj[0])).toFixed(2), hist:a.history.length};
`));
T('v4_hybrid', ()=>run(`
  const cfg = Object.assign({}, CFGD, {joint:'straight', mat:'pine'});
  const t0=Date.now(); const a=hybrid(cfg), b=hybrid(cfg); const ms=Date.now()-t0;
  return {ms, front:a.front.length, evals:a.evals, feasible:a.front.every(s=>s.feasible), same: sigOf(a)===sigOf(b),
    bestCost:+Math.min(...a.front.map(s=>s.obj[1])).toFixed(1), bestCap:+Math.max(...a.front.map(s=>s.obj[0])).toFixed(2), hist:a.history.length};
`));
T('v4_compareAlgorithms', ()=>run(`
  return compareAlgorithms(CFGD).map(r=>({algo:r.algo, front:r.front, hv:+r.hv.toFixed(3), feasRate:+r.feasRate.toFixed(3), evals:r.evals, ms:r.ms,
    bestCost:r.bestCost!=null?+r.bestCost.toFixed(1):null, bestCap:r.bestCap!=null?+r.bestCap.toFixed(2):null, bestLine:r.bestLine, hist:r.hist.length}));
`));
T('v4_mcdm', ()=>run(`
  const res = runAgents(CFGD);
  const w = ahpWeights(res.goal.a12, res.goal.a13, res.goal.a23).w;
  const m = mcdmCompare(res.front, w);
  const wE = entropyWeights(res.front);
  const cT = topsis(res.front, w);
  const byA = rankSolutions(res.front, w, 'ahp'), byT = rankSolutions(res.front, w, 'topsis'), byE = rankSolutions(res.front, w, 'entropy');
  return {n:m.n, agree:m.agree, rows:m.rows.map(r=>({name:r.name, w:r.w.map(v=>+v.toFixed(3)), top:r.top, rho:+r.rho.toFixed(3)})),
    wE:wE.map(v=>+v.toFixed(3)), cTmin:+Math.min(...cT).toFixed(3), cTmax:+Math.max(...cT).toFixed(3),
    topA:byA[0].ev.joint+'/'+byA[0].ev.mat, topT:byT[0].ev.joint+'/'+byT[0].ev.mat, topE:byE[0].ev.joint+'/'+byE[0].ev.mat,
    topALine:solLine(byA[0]), topTLine:solLine(byT[0]), topELine:solLine(byE[0]),
    topScoreA:+byA[0].score.toFixed(3), topScoreT:+byT[0].score.toFixed(3), topScoreE:+byE[0].score.toFixed(3)};
`));
T('v4_failures', ()=>run(`
  const a = failureRisks(C0, 2.0);
  const weak = computeFor('straight','pine', clampFor('straight', Object.assign({},P0,{Tw:22,Th:20,L:70})), 1200, 2.0);
  const b = failureRisks(weak, 2.0);
  return {n:a.length, range:a.every(r=>r.r>=0&&r.r<=1), top:a.slice(0,3).map(r=>({id:r.id, r:+r.r.toFixed(2), why:r.why})),
    weakTop:b.slice(0,3).map(r=>({id:r.id, r:+r.r.toFixed(2), why:r.why})), weakHigher:(b[0].r>=a[0].r)};
`));
T('v4_kb', ()=>run(`
  const all = KB_ALL();
  const rules = all.filter(k=>k.type==='rule');
  const mapped = rules.map(k=>({id:k.id, ok: !!C0.checks.find(x=>x.name===k.check)}));
  const packs = (store.packs||[]).map(p=>{ const ev=packEval(p); return {id:p.id, rules:ev.rules.length, tips:ev.tips.length, matOk:ev.matOk, bad:ev.bad, warn:ev.warn}; });
  return {total:all.length, rule:rules.length, knowhow:all.filter(k=>k.type==='knowhow').length, failure:all.filter(k=>k.type==='failure').length,
    mapped, packs};
`));
T('v4_audit', ()=>run(`
  const before = store.audit.length;
  auditLog('测试','单元测试','v4_audit','链式校验');
  const v1 = auditVerify();
  const e = store.audit[store.audit.length-1];
  const saved = e.detail; e.detail = '被篡改';
  const v2 = auditVerify();
  e.detail = saved;
  const v3 = auditVerify();
  return {added: store.audit.length-before, ok1:v1.ok, n:v1.n, tamperedOk:v2.ok, badAt:v2.badAt, restoredOk:v3.ok, hash:e.hash, prev:e.prev};
`));
T('v4_dxf', ()=>run(`
  const t = dxfText();
  const lines = t.split('\\r\\n');
  const layers = ['OUTLINE','MORTISE','TENON','CENTER','DIM'].map(n=>lines.filter(x=>x===n).length);
  return {bytes:utf8Len(t), ascii: !/[^\\x00-\\x7F]/.test(t), layers, lineCount:lines.filter(x=>x==='LINE').length,
    textCount:lines.filter(x=>x==='TEXT').length, hasHeader:t.indexOf('AC1009')>0, eof:t.trim().endsWith('EOF')};
`));
T('v4_zip', ()=>run(`
  const crc = crc32(new TextEncoder().encode('123456789'));
  const z = zipStore([{name:'a.txt',text:'abc'},{name:'榫卯.txt',text:'榫卯智构'}]);
  const dv = new DataView(z.buffer);
  return {crc:crc.toString(16), crcOk: crc===0xCBF43926, sigOk: dv.getUint32(0,true)===0x04034b50,
    eocdOk: dv.getUint32(z.length-22,true)===0x06054b50, entries:dv.getUint16(z.length-22+10,true), bytes:z.length};
`));
T('v4_loop', ()=>run(`
  const st = loopStages(), comp = complianceChecks(), tr = traceData(), dfm = dfmReportText();
  return {stages:st.map(s=>({id:s.id, lv:s.lv, main:s.main})), comp:comp.map(r=>({name:r.name, lv:r.lv, src:r.src})),
    traceKeys:Object.keys(tr), dfmLen:dfm.length, dfmHasComp:dfm.indexOf('合规校核')>0, dfmHasChain:dfm.indexOf('闭环各环状态')>0};
`));
T('v4_texts', ()=>run(`
  const res = runAgents(CFGD);
  ai.res = res; ai.cfg = CFGD; ai.front = res.front;
  ai.ahp = {a12:res.goal.a12, a13:res.goal.a13, a23:res.goal.a23};
  ai.method = 'ahp'; rerank();
  const t = {svg:svgText(), obj:objText(), stl:stlText(), bom:bomCsvText(), chain:chainCsvText(), params:paramsText(),
    project:projectText(), report:reportText(), handoff:handoffText(), dfm:dfmReportText(), trace:traceText()};
  const okJson = s=>{ try{ JSON.parse(s); return true; }catch(e){ return false; } };
  return {lens:Object.keys(t).reduce((o,k)=>(o[k]=t[k].length,o),{}),
    reportHasKano: t.report.indexOf('Kano')>0, reportHasTrace: t.report.indexOf('审批')>0 || t.report.indexOf('溯源')>0,
    handoffValid:okJson(t.handoff), traceValid:okJson(t.trace), paramsValid:okJson(t.params), projectValid:okJson(t.project),
    ranked:ai.ranked.length};
`));
T('v4_algo_run', ()=>run(`
  const o = {};
  ['nsga2','sfla','hybrid'].forEach(a=>{
    const cfg = Object.assign({}, CFGD, {algo:a});
    const r1 = runAgents(cfg), r2 = runAgents(cfg);
    o[a] = {front:r1.front.length, log:r1.log.length, best:r1.best? r1.best.ev.joint+'/'+r1.best.ev.mat : null,
      same: sigOf(r1)===sigOf(r2), feasible:r1.front.every(s=>s.feasible)};
  });
  return o;
`));
T('v4_tight_run', ()=>run(`
  const cfg = Object.assign({}, CFGD, {tight:true, strict:true, joint:'straight', mat:'pine'});
  const r1 = runAgents(cfg), r2 = runAgents(cfg);
  return {front:r1.front.length, feasible:r1.front.every(s=>s.feasible), same: sigOf(r1)===sigOf(r2),
    bestCost:+Math.min(...r1.front.map(s=>s.obj[1])).toFixed(1)};
`));
T('v4_approval', ()=>run(`
  const res = runAgents(CFGD);
  const s = res.ranked[0];
  const n0 = store.approvals.length;
  const j0 = state.joint+'/'+state.mat;
  requestApply(s);
  confirmApply(false);
  const a = store.approvals[0];
  return {added: store.approvals.length-n0, who:a.who, decision:a.decision, key:a.key, sol:a.sol, chain:auditVerify().ok,
    designBefore:j0, designAfter: state.joint+'/'+state.mat};
`));
T('v4_store', ()=>run(`
  return {gates:(store.gates||[]).map(g=>({id:g.id, n:g.items.length, done:g.items.filter(i=>i.ok).length})),
    tasks:(store.tasks||[]).length, taskDone:(store.tasks||[]).filter(t=>t.status==='done').length,
    packs:(store.packs||[]).length, kb:store.kb.length, team:TEAM.length, agents:AGENTS.length, version:APP_VERSION,
    nav:document.querySelectorAll('#nav button').length};
`));

/* 同一批候选在界面、交接、审批与实际设计中的口径应一致。 */
T('decision_sync', ()=>run(`
  const cfg=Object.assign({},CFGD,{text:'',F:3000,Wmax:100,Hmax:120,costMax:140,pop:24,gens:10,seed:41});
  return ['ahp','topsis','entropy'].map(method=>{
    ai.cfg=Object.assign({},cfg,{method});
    const result=runAgents(ai.cfg);
    const expected=rankSolutions(result.front,result.ahp.w,method)[0];
    const initial=expected && result.best.ev===expected.ev && result.best.score===expected.score;
    ai.front=result.front; ai.res=result; ai.method=method;
    ai.ahp={a12:5,a13:5,a23:1}; rerank();
    const first=ai.ranked[0],trace=traceData(),handoff=JSON.parse(handoffText());
    const a5=handoff.log[handoff.log.length-1].payload;
    const w=method==='entropy'?entropyWeights(ai.front):ahpWeights(5,5,1).w;
    const consistent=ai.res.best.ev===first.ev && a5.方案===solLine(first)
      && a5.得分===fmt(first.score,3) && trace.decision.recommended===a5.方案
      && trace.decision.weights.every((v,i)=>v===Number(fmt(w[i],4)))
      && a5.权重.every((v,i)=>v===fmt(w[i],3));
    return {method,initial,consistent};
  });
`));
T('form_sync', ()=>run(`
  const values={aiF:3000,aiW:100,aiH:120,aiCost:140,aiPop:24,aiGen:10,aiSeed:41};
  Object.keys(values).forEach(id=>document.getElementById(id).value=values[id]);
  switchTab('team'); switchTab('ai'); switchTab('ai');
  const f=aiReadForm();
  return [f.F,f.Wmax,f.Hmax,f.costMax,f.pop,f.gens,f.seed];
`));
T('approval_sync', ()=>run(`
  const s=ai.ranked[0];
  const status=()=>complianceChecks().find(x=>x.name==='推荐方案审批').lv;
  const delivered=()=>loopStages().find(x=>x.id==='dlv').lv;
  requestApply(s); confirmApply(false);
  const rejected=status()!=='pass';
  requestApply(s); confirmApply(true);
  const applied=state.F===3000 && state.req===s.ev.req && Math.abs(G.SF-s.ev.sf)<1e-8
    && Math.abs(G.cost-s.ev.cost)<1e-8 && status()==='pass';
  recordDelivery('test.svg','test');
  const generated=delivered()==='pass';
  state.params.HB++; G=compute();
  const invalidated=status()!=='pass' && delivered()!=='pass' && traceData().deliveries.length===0;
  state.params.HB--; G=compute();
  const restored=status()==='pass';
  const rate=store.rate; store.rate={labor:200}; G=compute();
  const repriced=status()!=='pass' && delivered()!=='pass' && loopStages().find(x=>x.id==='cost').lv==='bad';
  store.rate=rate; G=compute();
  return {rejected,applied,generated,invalidated,restored,repriced};
`));
/* V5.0：加载真实模型和装配模板，检查数据与面板显示是否相符。 */
T('v5_catalog', ()=>run(`
  const {ATLAS, MODELS, CATS} = __V5;
  const geometry = parts=>parts.length>0 && parts.every(p=>p.faces.length>0 &&
    p.faces.every(f=>{
      const vertices = Array.isArray(f) ? f : f?.p;
      return Array.isArray(vertices) && vertices.length>=3 &&
        vertices.every(v=>Array.isArray(v) && v.length===3 && v.every(Number.isFinite));
    }));
  const links = ATLAS.filter(a=>a.link);
  const {TPLS, loadTpl} = V5U.assembly;
  const counts = {burr:6,box:8,stool:14,table:15,altar:10,dougong:6,lattice:2};
  const assemblies = TPLS.map((t,i)=>{
    loadTpl(i);
    const displayed = parseInt(document.getElementById('tplMeta').textContent,10);
    return counts[t.id]===t.parts.length && displayed===t.parts.length && geometry(t.parts) &&
      t.parts.some(p=>p.step===1) && t.parts.every(p=>Number.isInteger(p.step) &&
        p.step>=1 && p.step<=t.steps.length && !!p.hidden===(p.step>1));
  });
  return {
    atlas:ATLAS.length===18 && new Set(ATLAS.map(a=>a.id)).size===18 &&
      ATLAS.every(a=>CATS.includes(a.cat) && a.story && a.arch.name && geometry(MODELS[a.id]())),
    direct:links.length===7 && links.every(a=>a.link===a.id && JOINTS[a.link]),
    presets:PRESETS.length===11 && new Set(PRESETS.map(p=>p.id)).size===11 &&
      Object.keys(JOINTS).length===9 && Object.keys(JOINTS).every(j=>PRESETS.some(p=>p.joint===j)),
    assembly:TPLS.length===7 && new Set(TPLS.map(t=>t.id)).size===7 &&
      TPLS.find(t=>t.id==='stool').steps.length===5 && assemblies.every(Boolean)
  };
`));
T('v5_joints', ()=>run(`
  const calc = (j,patch)=>computeFor(j,'pine',clampFor(j,{...P0,...patch}),1200,2,null);
  const close = (x,y)=>Math.abs(x-y)<1e-8;
  const round = calc('roundT',{}), haunch = calc('dajin',{p:20}), dove = calc('doveT',{p:20});
  const shoulder = L=>calc('baoshoulder',{Tw:43,alpha:12,L});
  const [short,turn,mid,last,over,limit] = [46,47,50,56,57,120].map(shoulder);
  const edge = c=>c.checks.find(k=>k.name==='榫眼两侧边距').lv;
  return {
    round:close(round.A,Math.PI/4*46*40) && close(round.Fcap,1.8*round.A) && close(round.SF,round.Fcap/1200),
    haunch:close(haunch.Fcap,1.8*46*40*0.8) && haunch.Vtenon===46*40*(70+20/2),
    wedge:calc('wedge',{p:0}).L===84 && calc('wedge',{p:100}).L===130,
    dove:dove.L===90 && dove.cavDepth===70 && close(dove.tipW,46+180*Math.tan(Math.PI/18)),
    shoulder:mid.mouthW===46 && close(mid.tipW,43+100*Math.tan(Math.PI/15)) &&
      close(mid.SF,3.225) && close(mid.cost,113.796) && mid.mins===72 && mid.badCount===0 && mid.warnCount===0,
    capacity:close(short.Fcap,3797.76) && [turn,mid,last,over,limit].every(c=>close(c.Fcap,3870)),
    edge:edge(last)==='pass' && edge(over)==='warn' && over.warnCount===1 && limit.L===66
  };
`));
T('v5_upgrade', ()=>run(`
  const previous = JSON.parse(JSON.stringify(store.tasks.filter(t=>t.id!=='T29')));
  const first = previous.find(t=>t.id==='T01');
  first.acceptance = first.acceptance.map(x=>x.replace('5 名成员','4 名成员'));
  previous[1].status = 'in_progress';
  const local = {id:'T98',title:'自建任务',status:'pending'};
  const migrated = upgradeV5Board([...previous,local]);
  const conflict = [...previous,{...local,id:'T29'}];
  const custom = [{...first,acceptance:['自定义验收']},...previous.slice(1)];
  const independent = [{...first,evidence:'local.md'},...previous.slice(1)];
  const unchanged = rows=>JSON.stringify(rows)===JSON.stringify(upgradeV5Board(rows));
  return {
    version:store.taskSeedVersion===3,
    migrated:migrated.length===30 && migrated.find(t=>t.id==='T29').owner==='徐溢彬' &&
      migrated.find(t=>t.id==='T01').acceptance.some(x=>x.includes('5 名成员')),
    preserved:migrated[1].status==='in_progress' && migrated.find(t=>t.id==='T98').title===local.title &&
      upgradeV5Board(custom)[0].acceptance[0]==='自定义验收',
    protected:[conflict,independent,[local],migrated].every(unchanged)
  };
`));
T('task_board', ()=>{
  const tasks = run('return store.tasks');
  const same = tasks.length===repoTasks.length && repoTasks.every((t,i)=>
    Object.keys(t).every(k=>JSON.stringify(tasks[i][k])===JSON.stringify(t[k])));
  return run(`
    const oldBoard = store.tasks, oldAudit = store.audit.slice(), oldSeq = store.auditSeq;
    const saved = localStorage.getItem(STORE_KEY);
    const item = {id:"T98",title:"本地任务",status:"pending",depends_on:[],acceptance:[]};
    const changed = {...item,title:"同号更新"}, extra = {...item,id:"T99",title:"新增任务"};
    const draft = JSON.stringify([changed, extra]);
    const rejects = (rows)=>{
      try{ mergeTaskList([],parseTaskList(JSON.stringify(rows)),true); return false; }
      catch(e){ return true; }
    };
    try{
      const invalid = [
        [{...item,work_items:"错误类型"}],[{...item,work_items:["备料"," 备料 "]}],
        [{...item,work_items:[]}],[{...item,work_items:[" "]}],
        [item,{...changed,id:"t98"}],[{...item,status:"archived"}],[{...item,status:"done"}],
        [{...item,status:"blocked"}],[{...item,acceptance:"无效"}],[{...item,depends_on:["T99"]}],
        [{...item,depends_on:["T99"]},{...extra,depends_on:["T98"]}]
      ].every(rejects);
      const imported = mergeTaskList([],parseTaskList(JSON.stringify({tasks:oldBoard})),true);
      const groups=memberGroups(imported);
      const assigned=groups.flatMap(g=>g.tasks);
      const wu=groups.find(g=>g.name==="吴俊").rows;
      const xu=groups.find(g=>g.name==="徐溢彬");
      const presentation=xu.tasks.length===1 && xu.tasks[0].id==="T29" &&
        xu.tasks[0].depends_on.join(",")==="T28" && xu.tasks[0].evidence==="docs/evidence/T29.md" &&
        xu.rows.map(r=>r.id).join(",")==="T29.1,T29.2,T29.3" && xu.rows.every(r=>r.task===xu.tasks[0]);
      const counts=groups.map(g=>g.tasks.length).join(",")==="19,4,3,2,1" &&
        assigned.length===29 && new Set(assigned.map(t=>t.id)).size===29 &&
        groups.every(g=>g.tasks.every(t=>t.owner===g.name)) && wu.length===19 &&
        wu.every(r=>r.task.owner==="吴俊" && r.task.evidence==="docs/evidence/"+r.task.id+".md") &&
        ["T23","T25","T26","T27"].map(id=>wu.filter(r=>r.id.startsWith(id+".")).length).join(",")==="5,4,4,6";
      const old=oldBoard.map(({work_items,...t})=>t);
      const origin=old.find(t=>t.id==="T25");
      const savedCustom=[{...origin,title:"自建工作"},{...origin,owner:"其他人"},{...origin,work_items:["自定义"]}];
      const migration=[restoreWorkItems(old),parseTaskList(JSON.stringify(old))].every(rows=>{
        const restored=memberGroups(rows);
        const group=restored.find(g=>g.name==="吴俊"), display=restored.find(g=>g.name==="徐溢彬");
        return group.tasks.length===4 && group.rows.length===19 &&
          display.tasks.length===1 && display.rows.length===3;
      }) &&
        restoreWorkItems(savedCustom).every((r,i)=>r===savedCustom[i]);
      const visible=rows=>taskSections(rows).map(s=>s.key+"="+s.list.length).join(",");
      const sections=visible([])==="" && visible(imported)==="done=29" &&
        visible([{...item,status:"blocked"}])==="blocked=1" &&
        visible([item,...imported])==="pending=1,done=29" &&
        visible([{...item,status:"review"},{...extra,status:"in_progress"}])==="in_progress=1,review=1";
      store.tasks = [item];
      previewTaskImport(draft,"tasks.json");
      closeForm();
      const cancelled = store.tasks.length===1 && store.tasks[0]===item && localStorage.getItem(STORE_KEY)===saved;
      previewTaskImport(draft,"tasks.json");
      formSubmit(()=> "keep"); closeForm();
      const kept = store.tasks.length===2 && store.tasks[0].title===item.title && store.tasks[1].id===extra.id;
      previewTaskImport(JSON.stringify([changed]),"tasks.json");
      formSubmit(()=> "replace"); closeForm();
      const replaced = store.tasks[0].title===changed.title && store.tasks[1].id===extra.id;
      store.tasks[1].status = "blocked"; store.tasks[1].blocked_by = "测试";
      advanceTask(extra.id);
      const resumed = store.tasks[1].status==="pending" && !store.tasks[1].blocked_by;
      return {same:${same}, counts, presentation, migration, sections, invalid, cancelled, kept, replaced, resumed,
        roundtrip:imported.length===oldBoard.length && imported.every((t,i)=>JSON.stringify(t.work_items)===JSON.stringify(oldBoard[i].work_items))};
    }finally{
      closeForm(); store.tasks = oldBoard; store.audit = oldAudit; store.auditSeq = oldSeq;
      if(saved===null) localStorage.removeItem(STORE_KEY); else localStorage.setItem(STORE_KEY,saved);
      storedRevision=saved;
    }
  `);
});

T('shared_design', ()=>run(`
  const prior=localStorage.getItem(STORE_KEY), previous=snapState(),last=store.last;
  try{
    location.hash="#p="+btoa(JSON.stringify({j:"through",m:"elm",P:P0,F:6350,r:2}));
    const opened=applyHash() && state.readonly && state.F===6350;
    persistNow();saveStore();
    const protectedOriginal=localStorage.getItem(STORE_KEY)===prior && store.last===last;
    location.hash="#p="+btoa(JSON.stringify({j:"unknown",m:"pine",P:P0}));
    const invalidRejected=!applyHash() && state.F===6350 && state.joint==="through";
    state.readonly=false;
    const other=JSON.stringify({...store,last:previous,mark:"newer"});
    localStorage.setItem(STORE_KEY,other);
    persistNow();
    const newerProtected=localStorage.getItem(STORE_KEY)===other;
    return {opened,protectedOriginal,invalidRejected,newerProtected};
  }finally{
    state.readonly=false;Object.assign(state,previous);location.hash="";store.last=last;
    if(prior===null)localStorage.removeItem(STORE_KEY);else localStorage.setItem(STORE_KEY,prior);
    storedRevision=prior;
  }
`));
console.log(JSON.stringify(out, null, 2));

/* ---------- 判定：回归基线 + V4.0 不变量 ---------- */
const fails = [];
const expect = (name, cond, detail)=>{ if(!cond) fails.push(name + (detail!==undefined ? ' — '+JSON.stringify(detail) : '')); };
const near = (a,b,eps)=>Math.abs(a-b) <= (eps===undefined?1e-9:eps);

/* 回归基线：优化前后必须逐项一致 */
expect('基线 承载力', out.computeFor_baseline.Fcap===3312, out.computeFor_baseline.Fcap);
expect('基线 安全系数', out.computeFor_baseline.SF===2.76, out.computeFor_baseline.SF);
expect('基线 成本', out.computeFor_baseline.cost===119.7, out.computeFor_baseline.cost);
expect('基线 工时', out.computeFor_baseline.mins===76.7, out.computeFor_baseline.mins);
expect('基线 不合格/提醒', out.computeFor_baseline.bad===0 && out.computeFor_baseline.warn===0, out.computeFor_baseline);
expect('基线 NSGA-II 前沿 30', out.nsga2.front===30 && out.nsga2.pop===30 && out.nsga2.hist===20, out.nsga2);
expect('基线 AHP 权重', near(out.ahp.w[0],0.714,1e-3) && near(out.ahp.w[1],0.143,1e-3) && out.ahp.ok, out.ahp);
expect('基线 协同前沿 120', out.runAgents.front===120 && out.runAgents.log===6, out.runAgents.front);
expect('基线 推荐解', out.runAgents.best && out.runAgents.best.line==='mitre/pine' && near(out.runAgents.best.cap,2.70,0.005) && near(out.runAgents.best.cost,92.8,0.05) && near(out.runAgents.best.score,0.753,0.0005), out.runAgents.best);
expect('基线 可复现', out.reproducible==='same', out.reproducible);
expect('基线 撤销重做', out.history.pushed===1 && out.history.restored===true && out.history.redoW===120, out.history);

/* V4.0 */
expect('Kano 分类结果', Array.isArray(out.v4_kano) && out.v4_kano.length>=5 && out.v4_kano.every(k=>'MOAIRQ'.indexOf(k.cat)>=0 && k.mu>=0 && k.mu<=1), out.v4_kano);
const K = id => out.v4_kano.find(k=>k.id===id);
expect('Kano 承载力→基本型', K('R1') && K('R1').cat==='M' && K('R1').action==='硬约束', K('R1'));
expect('Kano 截面上限→基本型', K('R2') && K('R2').cat==='M' && K('R2').action==='硬约束', K('R2'));
expect('Kano 成本上限→基本型', K('R3') && K('R3').cat==='M' && K('R3').action==='硬约束', K('R3'));
expect('Kano 成本尽量低→期望型', K('R4') && K('R4').cat==='O' && K('R4').action==='软目标', K('R4'));
expect('Kano 正面不见榫头→兴奋型', K('R7') && K('R7').cat==='A' && K('R7').action==='候选空间剪枝', K('R7'));
const FK = (f,d) => out.v4_fuzzyKano.find(k=>k.f===f && k.d===d);
expect('Kano 模糊表', out.v4_fuzzyKano.every(k=>k.mu>=0 && k.mu<=1) && FK(4,0).cat==='O' && FK(4,2).cat==='A' && FK(2,2).cat==='I' && FK(0,0).cat==='Q' && FK(0,2).cat==='R' && FK(1,0).cat==='M', out.v4_fuzzyKano);
expect('CSP 传播可行', out.v4_csp.feasibleHard && out.v4_csp.feasibleStrict && out.v4_csp.iterHard>=1 && out.v4_csp.constraints>=20, out.v4_csp);
expect('CSP 默认需求硬约束不收紧编码边界', out.v4_csp.sameHard===true, out.v4_csp.Bh);
expect('CSP 严格收紧比例边界', out.v4_csp.Bs[3][0] > out.v4_csp.B0[3][0] && out.v4_csp.Bs[3][1] < out.v4_csp.B0[3][1], out.v4_csp.Bs[3]);
expect('CSP 重载需求', typeof out.v4_csp_heavy.tightened==='boolean', out.v4_csp_heavy);
expect('SFLA 可行可复现', out.v4_sfla.front>0 && out.v4_sfla.feasible && out.v4_sfla.same && out.v4_sfla.hist===20, out.v4_sfla);
expect('混合协同可行可复现', out.v4_hybrid.front>0 && out.v4_hybrid.feasible && out.v4_hybrid.same && out.v4_hybrid.hist===20, out.v4_hybrid);
expect('算法对比三组', Array.isArray(out.v4_compareAlgorithms) && out.v4_compareAlgorithms.length===3 && out.v4_compareAlgorithms.every(r=>r.hv>0 && r.feasRate>=0 && r.feasRate<=1 && r.front>0), out.v4_compareAlgorithms);
expect('多准则决策', out.v4_mcdm.n>=3 && out.v4_mcdm.cTmin>=0 && out.v4_mcdm.cTmax<=1 && out.v4_mcdm.rows.every(r=>r.rho>=-1 && r.rho<=1) && near(out.v4_mcdm.wE.reduce((a,b)=>a+b,0),1,1e-6), out.v4_mcdm);
expect('决策对比与实际排序一致', out.v4_mcdm.rows[0].top[0]===out.v4_mcdm.topALine && out.v4_mcdm.rows[1].top[0]===out.v4_mcdm.topTLine && out.v4_mcdm.rows[2].top[0]===out.v4_mcdm.topELine, out.v4_mcdm);
expect('失效案例风险', out.v4_failures.n>=10 && out.v4_failures.range && out.v4_failures.weakHigher, out.v4_failures);
expect('规则组件与检查项对应', out.v4_kb.rule>=8 && out.v4_kb.mapped.every(m=>m.ok), out.v4_kb.mapped);
expect('技能包', out.v4_kb.packs.length===3 && out.v4_kb.packs.every(p=>p.rules>=3 && p.tips>=3), out.v4_kb.packs);
expect('审计链可校验且能发现篡改', out.v4_audit.added===1 && out.v4_audit.ok1 && out.v4_audit.tamperedOk===false && out.v4_audit.restoredOk, out.v4_audit);
expect('DXF 结构', out.v4_dxf.ascii && out.v4_dxf.hasHeader && out.v4_dxf.eof && out.v4_dxf.lineCount>30 && out.v4_dxf.layers.every(n=>n>=1), out.v4_dxf);
expect('ZIP 与 CRC32', out.v4_zip.crcOk && out.v4_zip.sigOk && out.v4_zip.eocdOk && out.v4_zip.entries===2, out.v4_zip);
expect('闭环八环', out.v4_loop.stages.length===8 && out.v4_loop.comp.length>=8 && out.v4_loop.dfmHasComp && out.v4_loop.dfmHasChain, out.v4_loop.stages);
expect('文本导出', out.v4_texts.reportHasKano && out.v4_texts.handoffValid && out.v4_texts.traceValid && out.v4_texts.paramsValid && out.v4_texts.projectValid && out.v4_texts.ranked>0, out.v4_texts);
expect('三算法全链路', ['nsga2','sfla','hybrid'].every(a=>out.v4_algo_run[a] && out.v4_algo_run[a].front>0 && out.v4_algo_run[a].same && out.v4_algo_run[a].feasible), out.v4_algo_run);
expect('严格收紧后仍可解', out.v4_tight_run.front>0 && out.v4_tight_run.feasible && out.v4_tight_run.same, out.v4_tight_run);
expect('人在回路退回不改动设计', out.v4_approval.added===1 && out.v4_approval.decision==='returned' && out.v4_approval.chain && out.v4_approval.designBefore===out.v4_approval.designAfter, out.v4_approval);
expect('协同数据播种', out.v4_store.gates.length===3 && out.v4_store.tasks===repoTasks.length && out.v4_store.taskDone===29 && out.v4_store.packs===3 && out.v4_store.team===5 && out.v4_store.agents===5 && out.v4_store.version==='6.1', out.v4_store);
expect('图鉴、参数模板与装配部件组', out.v5_catalog.atlas && Object.values(out.v5_catalog).every(Boolean), out.v5_catalog);
expect('五种新增节点与抱肩榫临界尺寸', out.v5_joints.shoulder && Object.values(out.v5_joints).every(Boolean), out.v5_joints);
expect('旧看板升级保留进度与同号自建任务', out.v5_upgrade.migrated && Object.values(out.v5_upgrade).every(Boolean), out.v5_upgrade);
expect('看板与仓库一致、导入有效、可取消和恢复', out.task_board.same && Object.values(out.task_board).every(Boolean), out.task_board);
expect('只读分享与跨窗口写入保护', out.shared_design?.opened && Object.values(out.shared_design).every(Boolean), out.shared_design);
expect('新增界面渲染冒烟', Object.keys(out.v4_render_smoke).length>=20 && Object.keys(out.v4_render_smoke).every(k=>out.v4_render_smoke[k].ok && out.v4_render_smoke[k].len>0), out.v4_render_smoke);
expect('交付包内容', out.v4_delivery_zip.glbOk && out.v4_delivery_zip.files.length>=10 && out.v4_delivery_zip.bytes>20000 && out.v4_delivery_zip.files.includes('交付清单.json'), out.v4_delivery_zip);

expect('三法决策与交接、溯源保持一致', Array.isArray(out.decision_sync) && out.decision_sync.length===3 && out.decision_sync.every(r=>r.initial && r.consistent),out.decision_sync);
expect('切换页签及重复进入保留手填约束', JSON.stringify(out.form_sync)==='[3000,100,120,140,24,10,41]',out.form_sync);
expect('审批、荷载、预算与交付记录按当前设计核验', typeof out.approval_sync==='object' && Object.values(out.approval_sync).every(Boolean),out.approval_sync);
if(fails.length){
  console.error('\nFAILED CHECKS ('+fails.length+'):\n' + fails.map(f=>' - '+f).join('\n'));
  process.exitCode = 1;
}else{
  console.log('\nALL CHECKS PASSED');
}
