/* KAMI Atlas – research results that go onto the public map by themselves.
   Rule set by the owner (25 Dec 2026): a new event, or a researched position of a 1944 target, is used without review
   when the research agent rates it over 80 % sure (confidence / confidencePct) and places it within 500 m (plusMinusM).
   Read for every visitor from the public research branch. The owner can take any of them off again
   (rules/auto-off-<id>, also read by every visitor). Loaded after the main script and targets.js. */
"use strict";
var AUTO=(()=>{
  const RAW="https://raw.githubusercontent.com/sumitprahangdale-lab/kampfmittel-history-map/research/results/";
  const MIN=80, MAXM=500, SRC="research-auto";
  let evs=[], sites={}, ready=false;
  const off=id=>!!S.rules?.["auto-off-"+id];
  const okEv=e=>Number.isFinite(e.confidence)&&e.confidence>MIN&&Number.isFinite(e.plusMinusM)&&e.plusMinusM<=MAXM&&e.lat!=null;
  const okSite=s=>{ const p=s?.pos; return p&&Number.isFinite(p.confidencePct)&&p.confidencePct>MIN&&Number.isFinite(p.plusMinusM)&&p.plusMinusM<=MAXM; };
  const get=f=>fetch(RAW+f+"?t="+Math.floor(Date.now()/36e5)).then(r=>r.ok?r.json():null).catch(()=>null);
  async function load(){
    const [n,ix]=await Promise.all([get("new.json"),get("index.json")]);
    S.sources[SRC]=S.sources[SRC]||{id:SRC,title:"Online research, added automatically (over 80 % sure, within 500 m)",short:"Research (automatic)",author:"KAMI research agent",kind:"chronology"};
    evs=(Array.isArray(n)?n:[]).filter(okEv).map(e=>({_id:e.id,_auto:true,date:e.date,place:e.place,lat:e.lat,lon:e.lon,locPrecision:"site",
      locNote:`Added automatically from research: ${e.confidence} % sure, within ${e.plusMinusM} m.`,missionClass:e.missionClass,targetType:e.targetType||"other",force:e.force||"",
      summary:e.summary,role:"unknown",sourceId:SRC,sourceRef:(e.sources||[])[0]?.title||"",sourceUrl:/^https?:\/\//.test((e.sources||[])[0]?.url||"")?e.sources[0].url:null,
      research:{short:e.short,long:e.long,rating:e.rating,why:e.why,disagreements:e.disagreements||[],sources:e.sources||[],researched:e.researched},
      autoConf:e.confidence,autoPm:e.plusMinusM}));
    sites=Object.fromEntries(Object.entries(ix?.sites||{}).filter(([,s])=>okSite(s)));
    ready=true; applySites(); mergeEvents();
  }
  /* events for mergeEvents(): left out when taken off, or when the owner already stored the same event */
  const events=()=>evs.filter(e=>!off(e._id));
  function applySites(){
    if (!ready||!window.BK?.byId) return 0; let n=0, back=0;
    for (const x of BK.sites||[]) if (x.auto&&(off(x.id)||S.rules?.["poi-"+x.id]?.position)){ Object.assign(x,x._orig); delete x._orig; x.auto=false; back++; }
    for (const [id,s] of Object.entries(sites)){ const x=BK.byId.get(id); if(!x||off(id)||x.auto) continue;
      if (S.rules?.["poi-"+id]?.position) continue; // a published position wins
      x._orig={lat:x.lat,lon:x.lon,how:x.how,pm:x.pm,conf:x.conf,by:x.by}; x.lat=s.pos.lat; x.lon=s.pos.lon; x.how="r"; x.pm=s.pos.plusMinusM; x.conf="high"; x.by=`research, ${s.pos.confidencePct} % sure (added automatically)`; x.auto=true; n++; }
    if (n||back){ if(typeof TL!=="undefined") TL.init(BK.t,POI.err); window.POI&&POI.draw&&POI.draw(); }
    return n;
  }
  async function takeOff(id,kind){
    await S.db.doc("rules/auto-off-"+id).set({kind:"auto-off",what:kind,at:new Date().toISOString()});
  }
  async function putBack(id){ await S.db.doc("rules/auto-off-"+id).delete(); }
  setTimeout(load,1800);
  return {events,applySites,takeOff,putBack,off,get list(){ return {events:evs,sites}; },get ready(){ return ready; },MIN,MAXM};
})();
