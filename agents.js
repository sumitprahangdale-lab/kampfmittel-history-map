/* KAMI Atlas – owner window "Research agents": the three nightly research runs, what each collected and when.
   Results come from the branch "research" (results/…, read through research.js), run times from that branch's
   commit history (public GitHub API, no key). Nothing here is shown to visitors. */
"use strict";
var AGENTS=(()=>{
  const REPO="sumitprahangdale-lab/kampfmittel-history-map", RAW=`https://raw.githubusercontent.com/${REPO}/research/results/`;
  const LIST=[
    {id:"check",name:"Check events",at:[23,4],path:"results/notes",
     what:"Takes attacks already on the map, a batch at a time, and looks for reliable sources: original records, official histories, archives, local history. Writes a short and a long summary, ranked sources, a rating, and better positions or dates where a source supports them."},
    {id:"find",name:"Find new events",at:[23,9],path:"results/new",
     what:"Searches town by town (about 6 km around each) for air raids, artillery, ground fighting and explosions that KAMI does not have yet. Keeps only events with an exact day, a named place and good sources."},
    {id:"sites",name:"Describe facilities",at:[23,14],path:"results/sites",
     what:"Researches the 1944 targets (factories, railway yards, power stations, ports): full name, what it made, what happened to it, attacks on the site, what is there today and, where a page gives it, its exact position."}];
  const RT={strong:["Well supported","--ok"],moderate:["Partly supported","--warn"],weak:["Weak evidence","--muted"],disputed:["Sources disagree","--crit"]};
  const pill=r=>`<span class="pill" style="color:var(${RT[r]?.[1]||"--muted"})">${RT[r]?.[0]||"not rated"}</span>`;
  const fmt=d=>new Date(d).toLocaleString("en-GB",{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Berlin"});
  const day=s=>s?new Date(s+"T12:00:00").toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"}):"";
  let dlg=null, commits={}, state=null, cur="check", busy=null;

  function next(at){ // next run, Berlin time
    const now=new Date(), b=new Date(now.toLocaleString("en-US",{timeZone:"Europe/Berlin"})), off=now-b, t=new Date(b); t.setHours(at[0],at[1],0,0); if(t<=b) t.setDate(t.getDate()+1);
    return new Date(t.getTime()+off);
  }
  function runs(l){ // commits of one night belong to one run
    const m=new Map(); for(const c of l){ const t=new Date(c.date), k=new Date(t.getTime()-12*3600e3).toISOString().slice(0,10); (m.get(k)||m.set(k,[]).get(k)).push(c); }
    return [...m.entries()].map(([k,c])=>({night:k,start:c[c.length-1].date,end:c[0].date,c}));
  }
  async function fetchAll(){
    const gh=p=>fetch(`https://api.github.com/repos/${REPO}/commits?sha=research&path=${p}&per_page=60`,{headers:{Accept:"application/vnd.github+json"}}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    const [a,b,c,s]=await Promise.all([...LIST.map(x=>gh(x.path)),fetch(RAW+"state.json?t="+Math.floor(Date.now()/3e5)).then(r=>r.ok?r.json():null).catch(()=>null),RSC.load()]);
    [a,b,c].forEach((l,i)=>commits[LIST[i].id]=(Array.isArray(l)?l:[]).map(x=>({date:x.commit?.committer?.date||x.commit?.author?.date,msg:(x.commit?.message||"").split("\n")[0],sha:x.sha?.slice(0,7)})).filter(x=>x.date));
    state=s;
  }
  function items(id){
    const ix=RSC.ix||{}, neu=RSC.neu||[];
    if (id==="check") return Object.entries(ix.notes||{}).map(([k,n])=>({on:n.on,title:`${n.date} · ${n.place}`,text:n.short,rating:n.rating,meta:`${n.nsrc||0} sources${n.sugg?` · ${n.sugg} suggestion${n.sugg>1?"s":""} for position or date`:""}`,act:"note",key:k}));
    if (id==="find") return neu.map(e=>({on:e.researched,title:`${e.date} · ${e.place}`,text:e.short||e.summary,rating:e.rating,meta:`${(e.sources||[]).length} sources · ${esc(e.force||"")}`,act:"new",key:e.id}));
    return Object.entries(ix.sites||{}).map(([k,s])=>({on:s.on,title:s.name,text:s.what,rating:s.rating,meta:`${s.nsrc||0} sources${s.pos?` · position ±${s.pos.plusMinusM>=1000?(s.pos.plusMinusM/1000)+" km":s.pos.plusMinusM+" m"}, ${s.pos.confidence} confidence`:" · no exact position found"}`,act:"site",key:k}));
  }
  const autoL=id=>{ if(typeof AUTO==="undefined"||!AUTO.ready) return null; const l=AUTO.list;
    return id==="find"?l.events.map(e=>({id:e._id,title:`${e.date} · ${e.place}`,conf:e.autoConf,pm:e.autoPm,kind:"event"}))
      :id==="sites"?Object.entries(l.sites).map(([k,x])=>({id:k,title:x.name,conf:x.pos.confidencePct,pm:x.pos.plusMinusM,kind:"site"})):null; };
  const autoN=id=>{ const l=autoL(id); return l?l.filter(x=>!AUTO.off(x.id)).length:null; };
  function autoBox(){
    const l=autoL(cur); if(!l) return "";
    return `<span class="lbl">On the public map automatically · over ${AUTO.MIN} % sure and within ${AUTO.MAXM} m</span>${l.length?l.map(x=>`<div class="find"><b>${esc(x.title)}</b><span class="hint">${x.conf} % sure · within ${x.pm} m${AUTO.off(x.id)?" · taken off the map":""}</span><div class="row">${AUTO.off(x.id)?`<button class="btn" data-agback="${esc(x.id)}">Put back on the map</button>`:`<button class="btn" data-agoff="${esc(x.id)}" data-agkind="${x.kind}">Take off the map</button>`}</div></div>`).join(""):`<span class="hint">None yet. From now on the agents rate every result from 0 to 100 %; results over ${AUTO.MIN} % that they place within ${AUTO.MAXM} m appear here and on the map without your review.</span>`}`;
  }
  function card(a){
    const l=items(a.id), r=runs(commits[a.id]||[]), last=r[0], n=next(a.at), hrs=Math.round((n-Date.now())/36e5*10)/10, stale=!last||Date.now()-new Date(last.end)>36*3600e3;
    const byR={}; l.forEach(x=>byR[x.rating]=(byR[x.rating]||0)+1);
    return `<button class="agcard${cur===a.id?" on":""}" data-ag="${a.id}" aria-pressed="${cur===a.id}">
      <span class="agname">${a.name}</span>
      <span class="hint">Every night ${String(a.at[0]).padStart(2,"0")}:${String(a.at[1]).padStart(2,"0")} · next in ${hrs<1?Math.round(hrs*60)+" min":hrs+" h"}</span>
      <span class="agbig">${l.length}<small> collected</small></span>
      <span class="agrow">${Object.entries(RT).filter(([k])=>byR[k]).map(([k,v])=>`<span style="color:var(${v[1]})">${byR[k]} ${v[0].toLowerCase()}</span>`).join(" · ")||"&nbsp;"}</span>
      <span class="hint">${last?`Last saved ${fmt(last.start)}${last.c.length>1&&new Date(last.end)-new Date(last.start)>=60e3?`–${new Date(last.end).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Berlin"})}`:""} · ${last.c.length} save${last.c.length>1?"s":""}`:"No run recorded yet"}</span>
      ${autoN(a.id)!=null?`<span class="hint"><b>${autoN(a.id)}</b> put on the public map automatically</span>`:""}
      ${stale?`<span class="hint" style="color:var(--warn)">No results in the last night.</span>`:""}</button>`;
  }
  function detail(){
    const a=LIST.find(x=>x.id===cur), l=items(cur).sort((x,y)=>String(y.on||"").localeCompare(String(x.on||""))), r=runs(commits[cur]||[]);
    const groups={}; l.forEach(x=>(groups[x.on||"undated"]=groups[x.on||"undated"]||[]).push(x));
    const towns=cur==="find"&&state?.towns?Object.entries(state.towns).sort((x,y)=>y[1].localeCompare(x[1])):[];
    return `<div class="agdetail">
      <div class="agcol"><h3>${a.name}</h3><p class="hint" style="margin:0">${a.what}</p>
        <span class="lbl" style="margin-top:10px">Runs (times are when results were saved)</span>
        ${r.length?r.slice(0,10).map(x=>`<details class="agrun"><summary><b>Night of ${new Date(x.night+"T12:00:00").toLocaleDateString("en-GB",{day:"numeric",month:"short"})}</b> · from ${fmt(x.start)} · ${x.c.length} save${x.c.length>1?"s":""}</summary>${x.c.map(c=>`<span class="hint"><span class="mono">${new Date(c.date).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Berlin"})}</span> ${esc(c.msg.replace(/^Research:\s*/,""))}</span>`).join("")}</details>`).join(""):`<span class="hint">No runs found. GitHub may be limiting requests; try again in an hour.</span>`}
        ${towns.length?`<span class="lbl" style="margin-top:10px">Towns searched</span><span class="hint">${towns.map(([t,d])=>`${esc(t[0].toUpperCase()+t.slice(1))} (${day(d)})`).join(", ")}</span>`:""}
        <span class="hint" style="margin-top:10px">Results wait on the research branch. Nothing reaches visitors until you accept or publish it.</span></div>
      <div class="agcol aglist">${autoBox()}${Object.keys(groups).length?Object.entries(groups).map(([d,xs])=>`<span class="lbl">Collected ${d==="undated"?"(no date)":day(d)} · ${xs.length}</span>${xs.slice(0,80).map(x=>`<div class="find"><b>${esc(x.title)}</b><div class="meta-line">${pill(x.rating)}<span class="hint">${esc(x.meta)}</span></div><span>${esc(x.text||"")}</span><div class="row"><button class="btn" data-ago="${x.act}" data-agk="${esc(x.key)}">${x.act==="site"?"Read on the map":x.act==="new"?"Show on the map":"Open the event"}</button></div></div>`).join("")}`).join(""):`<span class="hint">Nothing collected yet.</span>`}</div></div>`;
  }
  function paint(){
    if (!dlg||dlg.hidden) return;
    const u=dlg.querySelector("#ag-un"), hc=RSC.hiddenCount?RSC.hiddenCount():0; u.hidden=!hc; u.textContent=`Restore ${hc} rejected results`;
    dlg.querySelector("#ag-body").innerHTML=`<div class="agcards">${LIST.map(card).join("")}</div>${detail()}`;
    dlg.querySelectorAll("[data-ag]").forEach(b=>b.onclick=()=>{ cur=b.dataset.ag; paint(); });
    dlg.querySelectorAll("[data-ago]").forEach(b=>b.onclick=()=>go(b.dataset.ago,b.dataset.agk));
    dlg.querySelectorAll("[data-agoff]").forEach(b=>b.onclick=async()=>{ b.disabled=true; try{ await AUTO.takeOff(b.dataset.agoff,b.dataset.agkind); toast("Taken off the map for everyone."); }catch{ toast("Could not be saved."); } setTimeout(paint,800); });
    dlg.querySelectorAll("[data-agback]").forEach(b=>b.onclick=async()=>{ b.disabled=true; try{ await AUTO.putBack(b.dataset.agback); toast("Back on the map."); }catch{ toast("Could not be saved."); } setTimeout(paint,800); });
  }
  function go(kind,k){
    if (kind==="site"){ const x=window.BK&&BK.byId?.get(k); if(!x) return toast("Turn on “Show on the map” under Historical targets first."); close(); map.flyTo([x.lat,x.lon],14,{duration:.6}); setTimeout(()=>POI.detail(x),700); return; }
    if (kind==="new"){ const e=(RSC.neu||[]).find(x=>x.id===k); if(!e) return; close(); map.flyTo([e.lat,e.lon],13,{duration:.6}); setTimeout(()=>RSC.listNew&&RSC.listNew([e]),700); return; }
    const n=RSC.ix?.notes?.[k], e=n&&S.events.find(x=>n.ids.includes(x._id)); if(!e) return toast("This event is not on the map any more."); close(); openSource(e);
  }
  function ui(){
    if (dlg) return;
    const css=document.createElement("style"); css.textContent=`
    .agmodal{position:fixed;inset:0;z-index:4000;background:rgba(20,24,28,.5);display:flex}
    .agwrap{margin:auto;width:min(1240px,96vw);height:min(880px,92vh);background:var(--panel);color:var(--ink);border-radius:10px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.3)}
    .aghead{display:flex;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid var(--line)}.aghead h2{margin:0;font-size:18px}
    #ag-body{flex:1;min-height:0;display:flex;flex-direction:column;gap:14px;padding:16px 18px;overflow:hidden}
    .agcards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;flex:none}
    .agcard{all:unset;cursor:pointer;display:flex;flex-direction:column;gap:4px;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:var(--panel)}
    .agcard.on{outline:2px solid var(--sel);background:color-mix(in srgb,var(--sel) 6%,var(--panel))}.agcard:focus-visible{outline:2px solid var(--sel)}
    .agname{font-weight:600;font-size:16px}.agbig{font-size:28px;font-weight:600;line-height:1.1}.agbig small{font-size:13px;font-weight:400;color:var(--muted)}.agrow{font-size:13px}
    .agdetail{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:16px}
    .agcol{display:flex;flex-direction:column;gap:6px;overflow:auto;min-height:0}.agcol h3{margin:0;font-size:16px}
    .agrun summary{cursor:pointer;font-size:13px;padding:3px 0}.agrun .hint{display:block;padding-left:12px}
    @media (max-width:800px){.agcards,.agdetail{grid-template-columns:1fr}}`;
    document.head.appendChild(css);
    dlg=document.createElement("div"); dlg.className="agmodal"; dlg.hidden=true; dlg.setAttribute("role","dialog"); dlg.setAttribute("aria-modal","true"); dlg.setAttribute("aria-label","Research agents");
    dlg.innerHTML=`<div class="agwrap"><div class="aghead"><h2>Research agents</h2><span class="hint">Three scheduled runs search the web each night and save what they find to the research branch.</span><button class="btn" id="ag-un" style="margin-left:auto" hidden>Restore rejected results</button><button class="btn" id="ag-re">Refresh</button><button class="btn" id="ag-x">Close</button></div><div id="ag-body"><span class="hint">Loading…</span></div></div>`;
    document.body.appendChild(dlg);
    dlg.querySelector("#ag-x").onclick=close; dlg.addEventListener("click",e=>{ if(e.target===dlg) close(); });
    dlg.addEventListener("keydown",e=>{ if(e.key==="Escape") close(); });
    dlg.querySelector("#ag-re").onclick=()=>{ busy=null; open(true); };
    dlg.querySelector("#ag-un").onclick=()=>{ const n=RSC.restoreHidden(); toast(`${n} rejected results are back in your lists.`); paint(); };
  }
  function close(){ if(dlg) dlg.hidden=true; }
  async function open(force){
    if (!KHM.isOwner) return; ui(); dlg.hidden=false; dlg.querySelector("#ag-x").focus();
    if (force||!busy){ dlg.querySelector("#ag-body").innerHTML=`<span class="hint">Loading what the agents collected…</span>`; busy=fetchAll(); }
    await busy; paint();
  }
  return {open,close};
})();
