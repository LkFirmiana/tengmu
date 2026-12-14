const fs = require('fs');
const vm = require('vm');

const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');
const m = html.match(/<script>\n"use strict";([\s\S]*?)<\/script>/);
if(!m){ console.error('script not found'); process.exit(1); }
const src = '"use strict";' + m[1];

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
    title:'', options:[], children:[], parentNode:null, offsetWidth:0, offsetTop:0,
    clientWidth:640, clientHeight:300, width:640, height:300, checked:false, disabled:false,
    classList:{add(){},remove(){},toggle(){},contains(){return false}},
    addEventListener(){}, removeEventListener(){}, appendChild(){}, insertAdjacentHTML(){},
    querySelectorAll(){return []}, querySelector(){return null}, scrollTo(){}, focus(){},
    getBoundingClientRect(){return {left:0,top:0,width:640,height:300}},
    getContext(){ return ctxProxy(); },
    setAttribute(){}, getAttribute(){return null}, remove(){}, click(){}
  };
  return el;
}
const els = {};
const document = {
  getElementById(id){ if(!els[id]) els[id] = makeEl(id); return els[id]; },
  querySelector(){ return null; },
  querySelectorAll(){ return []; },
  createElement(){ return makeEl('tmp'); },
  addEventListener(){},
  body: makeEl('body'),
  documentElement: makeEl('html')
};
const store = {};
const sandbox = {
  document,
  window: { devicePixelRatio:1, addEventListener(){} },
  localStorage: { getItem:k=>(k in store?store[k]:null), setItem:(k,v)=>{store[k]=String(v);}, removeItem:k=>{delete store[k];} },
  requestAnimationFrame: fn=>setTimeout(()=>fn(Date.now()),0),
  cancelAnimationFrame: ()=>{},
  performance: { now: ()=>Date.now() },
  location: { href:'http://localhost/', hash:'', pathname:'/', search:'' },
  history: { replaceState(){} },
  navigator: { clipboard: { writeText: ()=>Promise.resolve() } },
  console, Math, Date, JSON, Number, String, Array, Object, Infinity, isFinite, parseFloat, parseInt,
  setTimeout, clearTimeout, Blob: function(){ this.parts=[]; },
  URL: { createObjectURL: ()=>'blob:x', revokeObjectURL(){} },
  FileReader: function(){},
  prompt: ()=>null, alert: ()=>{}
};
sandbox.window.document = document;
vm.createContext(sandbox);
try{
  vm.runInContext(src, sandbox, {filename:'app.js'});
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
console.log(JSON.stringify(out, null, 2));
