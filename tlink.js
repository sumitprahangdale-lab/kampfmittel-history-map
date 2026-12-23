/* KAMI Atlas – connect events with the 1944 target list (The Bomber's Baedeker, data/baedeker.json).
   An air attack is linked to a listed target in the same town when
     – a word that only that target has (works name, suburb) appears in the event's text: "by name", or
     – the event's target type fits exactly one listed target of the town: "by type".
   A linked event whose own position is only the town (or vaguer) is shown at the target, with the target's error radius.
   Positions are not stored: the original stays in e._raw and is what gets saved. Works in the browser and in node (tests). */
"use strict";
var TL=(()=>{
  const nrm=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ß/g,"ss").replace(/ae/g,"a").replace(/oe/g,"o").replace(/ue/g,"u");
  const dist=(a,b,c,d)=>Math.hypot((a-c)*110.6,(b-d)*111.3*Math.cos((a+c)/360*Math.PI));
  /* words that say what kind of place it is, not which one */
  const STOP=new Set(("railway railways junction junctions marshalling yard yards goods station stations main central repair shops shop works workshops factory factories plant plants "+
    "power gas gasworks electricity electric generating sub substation transformer water waterworks harbour harbours port docks dock basin canal lock locks bridge bridges viaduct "+
    "shipyard shipyards yards aircraft aero engine engines motor motors component components assembly airfield aerodrome air park depot depots store stores barracks "+
    "chemical chemicals explosives oil refinery refineries synthetic hydrogenation fuel benzol coke coking ovens colliery collieries mine mines pit steel iron foundry rolling mill mills "+
    "metal metals light alloy alloys copper zinc lead aluminium tyre tyres rubber ball bearing bearings optical instruments precision tools machine machines textile textiles "+
    "paper food storage north south east west northern southern eastern western upper lower new old great small large and the der die das und fur von am an im bei zu "+
    "area city town district centre center region quarter suburb suburbs road street strasse adolf hitler horst wessel goering repairs overhaul post office lorries used near between about "+
    "company limited gmbh werk werke werken fabrik fabriken bahnhof hauptbahnhof hbf verschiebebahnhof gaswerk kraftwerk umspannwerk hafen ag kg co st sankt bad").split(" "));
  /* event target types → kinds of listed targets */
  const FIT={"marshalling yard":["rail"],rail:["rail"],oil:["oil"],harbour:["port","ship"],airfield:["air"]};
  const SPEC=[[/\b(ball ?bearings?|kugellager)\b/,["arms","metal"]],[/\b(aircraft (factory|works|plant|assembly)|aero ?engine|flugzeugwerk)/,["arms","air"]],
    [/\b(synthetic oil|hydrogenation|oil refiner\w*|benzol|hydrierwerk)/,["oil"]],[/\b(power station|kraftwerk)\b/,["power"]],[/\b(gas ?works|gaswerk)\b/,["gas"]],
    [/\b(marshalling yards?|rangierbahnhof|verschiebebahnhof|rail(way)? yards?)\b/,["rail"]],[/\b(u-?boat|submarine) (yard|pens?|works)|\bshipyards?\b|\bwerft\b/,["ship"]],[/\btank (factory|works|plant)|panzerwerk/,["arms"]]];
  let T=null, grid=null, on=true;
  try{ on=typeof localStorage==="undefined"||localStorage.getItem("khm-tgt")!=="0"; }catch{}
  const key=(a,b)=>Math.floor(a*5)+","+Math.floor(b*5);

  /* towns with their targets, prepared once */
  function init(towns,errOf){
    T=towns.map(t=>{
      const own=new Set(nrm(t.name).split(/[^a-z0-9]+/));
      const sites=t.sites.map(s=>{
        const src=(String(s.n).match(/\b[A-ZÄÖÜ][\wäöüß.&-]*/g)||[]).join(" ")+" "+(s.how==="d"?s.by:"");
        const words=new Set(nrm(src).split(/[^a-z0-9]+/).filter(w=>w.length>=4&&!STOP.has(w)&&!own.has(w)&&!/^\d+$/.test(w)));
        return {s,words,cat:s.type,err:errOf(s)};
      });
      // a word is only distinctive if no other target of the same town has it
      const cnt={}; sites.forEach(x=>x.words.forEach(w=>cnt[w]=(cnt[w]||0)+1));
      sites.forEach(x=>x.words=[...x.words].filter(w=>cnt[w]===1));
      return {t,sites,own,r:Math.max(4,errOf({how:"t",town:t}))};
    });
    grid=new Map(); T.forEach(o=>{ for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++){ const k=key(o.t.lat+i/5,o.t.lon+j/5); (grid.get(k)||grid.set(k,[]).get(k)).push(o); } });
  }
  function townOf(e){
    const l=grid.get(key(e.lat,e.lon)); if(!l) return null; const p=nrm(e.placeAsWritten||e.place);
    let best=null, bd=1e9;
    for (const o of l){ const d=dist(e.lat,e.lon,o.t.lat,o.t.lon); if(d>o.r+2) continue;
      const named=[...o.own].some(w=>w.length>=4&&p.includes(w)); const sc=d-(named?50:0); if(sc<bd){ bd=sc; best=o; } }
    return best;
  }
  const textOf=e=>nrm([e.place,e.placeAsWritten,e.summary,e.quote,e.target,e.mission].filter(Boolean).join(" "));
  function link(e){
    if (e.lat==null||e.missionClass==="ground"||e.leaflets||e.sea) return null;
    const o=townOf(e); if(!o||!o.sites.length) return null;
    const tx=" "+textOf(e).replace(/[^a-z0-9]+/g," ")+" ";
    // 1. by name
    const pw=new Set(nrm(e.place).split(/[^a-z0-9]+/)), has=w=>!pw.has(w)&&tx.includes(" "+w+" ");
    const hit=o.sites.filter(x=>x.words.some(has));
    if (hit.length){
      const placed=hit.filter(x=>x.s.how!=="t");
      if (placed.length&&placed.every(x=>dist(x.s.lat,x.s.lon,placed[0].s.lat,placed[0].s.lon)<=1.5))
        return {by:"name",word:placed[0].words.find(has),site:placed[0].s,also:hit.length-1,err:Math.max(...placed.map(x=>x.err)),town:o.t};
      if (hit.length===1) return {by:"name",word:hit[0].words.find(has),site:hit[0].s,also:0,err:hit[0].err,town:o.t,noPos:true};
    }
    // 2. by type: the event's target type fits exactly one listed target (or several at one spot)
    let kinds=null; for (const [rx,k] of SPEC) if (rx.test(tx)){ kinds=k; break; }
    if (!kinds&&(e.targetType==="city area"||!e.targetType||e.targetType==="other")) return null;
    if (!kinds) kinds=FIT[e.targetType]; if(!kinds) return null;
    const fit=o.sites.filter(x=>kinds.includes(x.cat)); if(!fit.length) return null;
    const placed=fit.filter(x=>x.s.how!=="t");
    if (placed.length===fit.length&&placed.every(x=>dist(x.s.lat,x.s.lon,placed[0].s.lat,placed[0].s.lon)<=1.5))
      return {by:"type",site:placed[0].s,also:fit.length-1,err:Math.max(...placed.map(x=>x.err)),town:o.t};
    if (fit.length===1) return {by:"type",site:fit[0].s,also:0,err:fit[0].err,town:o.t,noPos:true};
    return {by:"type",site:null,cands:fit.map(x=>x.s),town:o.t};
  }
  /* returns the list with linked events copied; only positions vaguer than the target's are moved */
  const RANK={verified:5,site:4,target:3.5,town:3,area:2,uncertain:1};
  function apply(list){
    if (!T) return list; let n=0, moved=0;
    const out=list.map(e=>{
      const L=link(e); if(!L) return e; n++;
      const c={...e,_tgt:L};
      const reviewed=e.review&&(e.review.status==="confirm"||e.review.status==="move");
      if (on&&L.site&&!L.noPos&&!reviewed&&(RANK[e.locPrecision]??2)<=3){
        const d=dist(e.lat,e.lon,L.site.lat,L.site.lon); L.moved=d;
        if (d>=0.3){ c._raw={lat:e.lat,lon:e.lon,locPrecision:e.locPrecision,locNote:e.locNote}; c.lat=L.site.lat; c.lon=L.site.lon; c.locPrecision="target"; moved++; }
      } else if (L.site) L.off=dist(e.lat,e.lon,L.site.lat,L.site.lon);
      return c;
    });
    TL.stats={linked:n,moved}; return out;
  }
  /* what gets written back: never the borrowed position */
  function raw(e){ const b={...e,...(e._raw||{})}; delete b._raw; delete b._tgt; if(b.locNote===undefined) delete b.locNote; return b; }
  function setOn(v){ on=v; try{ localStorage.setItem("khm-tgt",v?"1":"0"); }catch{} }
  return {init,link,apply,raw,setOn,get on(){ return on; },get ready(){ return !!T; },stats:{linked:0,moved:0}};
})();
if (typeof module!=="undefined") module.exports=TL;
