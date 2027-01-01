import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {create,advance,intervene,demo,flowFields} from "../public/simulation.js";
import {geography,W} from "../public/geography.js";
import {decode, save, slots} from "../public/storage.js";
const world = (q={}) => {const config={...demo,...q},g=geography(config);return {g,s:create(config,g)};};
const total=(a,k)=>a.reduce((n,c)=>n+c[k],0);
const audit=(flow,before,after)=>{
  assert.equal(total(flow.rows,"before"),before);
  assert.equal(total(flow.rows,"after"),after);
  assert.equal(total(flow.rows,"migration"),0);
  for(const r of flow.rows) assert.equal(r.after,r.before+r.births-r.deaths+r.migration-r.war-r.flood-r.quake-r.abandon+r.external);
};
test("GEN-01: a truce must not abort unrelated existing wars",()=>{
  const {s,g}=world({count:3});s.year=10;s.rng=5;
  for(const [a,b] of [[0,1],[0,2],[1,2]])s.relations[a+"-"+b]={a,b,status:"war",score:-40,since:1};
  advance(s,g);
  assert.equal(s.relations["0-1"].status,"peace");
  assert.deepEqual(s.demography.annual.rows.map(r=>r.war),[96,96,96]);
});
test("GEN-02: annual causal accounting across founding, flooding, conflicts and migration",()=>{
  const causes=new Set();
  for(const q of [{count:1},{count:6},{seed:"Atlântico"}]){
    const {s,g}=world(q);
    for(let i=0;i<800;i++){
      const prior=total(s.cities,"pop");advance(s,g);
      const flow=s.demography.annual;
      audit(flow,prior,total(s.cities,"pop"));
      for(const r of flow.rows)for(const k of flowFields)if(r[k])causes.add(k);
      if(i%100===0)assert.deepEqual(decode(JSON.stringify(s)),s);
    }
  }
  for(const k of ["births","deaths","migration","flood","war"])assert.ok(causes.has(k),k);
});
test("GEN-02: external arrivals, repeated direct earthquake and eventual removal",()=>{
  const {s,g}=world({count:1,pop:100});const c=s.cities[0];
  for(let i=0;i<10;i++)intervene(s,g,"quake",c.x,c.y);
  audit(s.demography.direct,0,total(s.cities,"pop"));
  assert.equal(total(s.demography.direct.rows,"external"),100);
  assert.ok(total(s.demography.direct.rows,"quake")>0);
  const before=total(s.cities,"pop");
  advance(s,g);
  audit(s.demography.annual,before,0);
  assert.ok(total(s.demography.annual.rows,"abandon")>0);
  const prior=total(s.cities,"pop"),i=g.land[0].i;
  assert.equal(intervene(s,g,"people",i%W,Math.floor(i/W)),undefined);
  audit(s.demography.direct,prior,100);
  assert.deepEqual(decode(JSON.stringify(s)),s);
});
test("GEN-05: malformed schema, references, chronology and aggregates rejected",()=>{
  const {s}=world();
  const changes=[s=>s.civs[0].pop=42,s=>s.civs[0].towns=88,s=>s.cities[0].unrest=20,
    s=>s.stats[0].year=9999,s=>s.stats[0].pop=999999,s=>s.cities[0].plague=6,
    s=>s.cities[0].owner=999,s=>s.civs[0].color=s.civs[1].color,s=>s.civs[0].area++,
    s=>{s.cities[0].x=s.cities[1].x;s.cities[0].y=s.cities[1].y;},
    s=>s.demography.direct.rows[0].external++,s=>s.cities[0].born=1,
    s=>s.log[0].type="constructor",s=>{s.log[0].type="tech";s.log[0].extra=0;},s=>s.cities[0].x=String(s.cities[0].x),s=>{const c=s.cities[0];s.effects.push({type:"rain",x:String(c.x),y:c.y,until:35});},s=>s.cities[0].food=1.5,s=>s.stats.push({...s.stats[0]})];
  for(const change of changes){const t=structuredClone(s);change(t);assert.throws(()=>decode(JSON.stringify(t)));}
});
test("GEN-05: valid legacy save preserved byte-for-byte in state and deterministic after restore",()=>{
  const raw=fs.readFileSync(new URL("./fixtures/legacy.json",import.meta.url),"utf8");
  const s=decode(raw),copy=JSON.parse(raw);
  assert.deepEqual(s,copy);
  assert.ok(s.cities.some(c=>c.unrest>1));
  const g=geography(s.config),g2=geography(copy.config);
  advance(s,g,50);advance(copy,g2,50);
  assert.deepEqual(s,copy);
  assert.deepEqual(decode(JSON.stringify(s)),s);
});
test("GEN-01: conquest rebuilds remaining pairs without duplicate or extinct-owner processing",()=>{
  const {s,g}=world({count:3});s.year=10;s.rng=0;
  const a=s.cities[0],t=g.land.find(t=>{
    const d=Math.hypot(t.i%W+.5-a.x,Math.floor(t.i/W)+.5-a.y);return d>6&&d<10;
  });
  s.cities[1].x=t.i%W+.5;s.cities[1].y=Math.floor(t.i/W)+.5;
  a.pop=s.civs[0].pop=100000;a.food=300000;
  for(const [a,b] of [[0,1],[0,2],[1,2]])s.relations[a+"-"+b]={a,b,status:"war",score:-40,since:1};
  advance(s,g);
  assert.equal(s.cities[1].owner,0);
  assert.deepEqual(s.demography.annual.rows.map(r=>r.war),[8797,49,49]);
  assert.deepEqual(Object.keys(s.relations),["0-2"]);
  assert.ok(s.log.some(e=>e.year===11&&e.type==="conquer"));
  assert.ok(s.log.some(e=>e.year===11&&e.type==="end"));
});
test("GEN-05: rollback metadata from earlier year is historical, same-year contradiction rejected",()=>{
  const {s,g}=world();advance(s,g,20);
  const oldMetadata=structuredClone(s.demography);
  advance(s,g);s.demography=oldMetadata;
  assert.deepEqual(decode(JSON.stringify(s)),s);
  const altered = structuredClone(s);
  altered.demography.annual.rows[0].name = "ghost";
  assert.throws(()=>decode(JSON.stringify(altered)),/ledger/);
  advance(s,g);
  assert.equal(s.demography.annual.year,s.year);
  const curr=structuredClone(s.demography);
  const c=s.cities[0];intervene(s,g,"quake",c.x,c.y);s.demography=curr;
  assert.throws(()=>decode(JSON.stringify(s)),/ledger/);
});
test("GEN-01: a previously unreachable pair can become eligible after conquest",()=>{
  const {s,g}=world({count:3});
  const coords=[[74.5,40.5],[16.5,42.5],[50.5,34.5]];
  for(const [i,c] of s.cities.entries()){
    [c.x,c.y]=coords[i];c.pop=i===0?10000:1100;c.food=i===0?30000:3300;
    s.civs[i].pop=c.pop;
  }
  s.year=10;s.rng=0;s.relations={"0-2":{a:0,b:2,status:"war",score:-40,since:1}};
  advance(s,g);
  assert.deepEqual(s.cities.map(c=>c.owner),[0,1,0]);
  assert.equal(s.relations["0-1"].since,11);
  assert.equal(s.relations["0-1"].status,"neutral");
});

test("GEN-05: direct and annual balances reject impossible ghost populations and conflicting samples",()=>{
  const {s,g}=world();
  let bad=structuredClone(s);
  bad.demography.direct.rows[0].after+=100;bad.demography.direct.rows[0].external+=100;
  assert.throws(()=>decode(JSON.stringify(bad)),/ledger/);
  const directGhost={id:0,name:"ghost",before:0,after:0,births:0,deaths:0,migration:0,war:0,flood:0,quake:s.config.pop,abandon:0,external:s.config.pop};
  bad=structuredClone(s);bad.serial++;bad.demography.direct.rows.push({...directGhost,id:bad.serial-1});
  assert.throws(()=>decode(JSON.stringify(bad)),/ledger/);
  const historical=structuredClone(s.demography.direct);
  advance(s,g,5);
  bad=structuredClone(s);bad.demography.direct=historical;
  // Make the historical direct ledger internally balanced and the external
  // founding entry correct, but incompatible with the retained sample.
  bad.demography.direct.rows[0].after-=100;bad.demography.direct.rows[0].quake+=100;
  assert.throws(()=>decode(JSON.stringify(bad)),/ledger/);
  bad=structuredClone(s);bad.serial++;bad.demography.annual.rows.push({...directGhost,id:bad.serial-1,external:0,quake:0,births:100,deaths:100});
  assert.throws(()=>decode(JSON.stringify(bad)),/ledger/);
  assert.deepEqual(decode(JSON.stringify(s)),s);
});
test("GEN-05: malformed save index preserves index and manual save bytes",()=>{
  const data=new Map([["genesis.slots","{broken"],["genesis.save0","original"]]);
  const local=globalThis.localStorage;
  globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  try{
    assert.equal(slots(),null);
    assert.equal(save(world().s),false);
    assert.deepEqual([...data],[["genesis.slots","{broken"],["genesis.save0","original"]]);
  }finally{if(local===undefined)delete globalThis.localStorage;else globalThis.localStorage=local;}
});
