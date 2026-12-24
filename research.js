/* KAMI Atlas – results of the research agent (agent/AGENT.md).
   The agent writes to the branch "research"; this page reads the files from there. The owner checks them; only accepted results are stored in the database and shown to visitors. */
"use strict";
var RSC=(()=>{
  const BASE="https://raw.githubusercontent.com/sumitprahangdale-lab/kampfmittel-history-map/research/results/";
  const RT={strong:["Well supported","--ok"],moderate:["Partly supported","--warn"],weak:["Weak evidence","--muted"],disputed:["Sources disagree","--crit"]};
  const TIER={A:"Original records",B:"Official histories and archives",C:"Research and local history",D:"Leads only"};
  let ix=null, neu=[], loading=null, err=false; const notes={}, byId=new Map(), byKey=new Map();
  const hid=(()=>{ try{ return new Set(JSON.parse(localStorage.getItem("khm-rs-hidden")||"[]")); }catch{ return new Set(); } })();
  const done=(()=>{ try{ return new Set(JSON.parse(localStorage.getItem("khm-rs-done")||"[]")); }catch{ return new Set(); } })();
  const hide=(k,ok)=>{ hid.add(k); if(ok) done.add(k); try{ localStorage.setItem("khm-rs-hidden",JSON.stringify([...hid])); localStorage.setItem("khm-rs-done",JSON.stringify([...done])); }catch{} };
  /* rejected results only leave this browser's list; the agents' files stay. This brings them back. */
  function restoreHidden(){ const n=[...hid].filter(k=>!done.has(k)).length; for(const k of [...hid]) if(!done.has(k)) hid.delete(k); try{ localStorage.setItem("khm-rs-hidden",JSON.stringify([...hid])); }catch{} panel(); return n; }
  const hiddenCount=()=>[...hid].filter(k=>!done.has(k)).length;
  const web=u=>/^https?:\/\//i.test(u||"")?u:null;
  const get=async f=>{ const r=await fetch(BASE+f+"?t="+Math.floor(Date.now()/3e5)); if(!r.ok) throw new Error(r.status); return r.json(); };
  const key=(d,p)=>d+"|"+norm(String(p||"").replace(/\(.*?\)|\/.*|,.*/g,"")).trim();
  function load(){ return loading||(loading=(async()=>{ try{ ix=await get("index.json"); neu=await get("new.json"); for(const [k,n] of Object.entries(ix.notes)){ n.ids.forEach(i=>byId.set(i,k)); byKey.set(key(n.date,n.place),k); } err=false; if(window.POI) POI.draw(); }catch{ err=true; loading=null; } panel(); })()); }
  function auth(){ if(KHM.isOwner) load(); }
  const pill=r=>`<span class="pill" style="color:var(${RT[r]?.[1]||"--muted"})">${RT[r]?.[0]||"not rated"}</span>`;
  const noteOf=e=>byId.get(e._id)||(e._members||[]).map(m=>byId.get(m._id)).find(Boolean)||(e.missionClass!=="ground"?byKey.get(key(e.date,e.place)):null);
  const long=t=>esc(t).replace(/\[(\d+)\]/g,'<sup>[$1]</sup>').replace(/\n+/g,"<br><br>");

  /* ---------- facilities (historical targets) ---------- */
  const siteDoc=id=>{ const d=S.rules?.["poi-"+id]; return d?.kind==="poi"?d:null; };
  const siteBrief=id=>siteDoc(id)||(KHM.isOwner&&ix?.sites?.[id])||null; // name and one sentence for the popup
  async function site(id){ // {r: note, pub: visible to visitors, newer: a fresher note waits}
    const d=siteDoc(id); if(!KHM.isOwner) return d?{r:d,pub:true}:null; await load(); const s=ix?.sites?.[id];
    if (!s||(d&&d.researched>=s.on)) return d?{r:d,pub:true}:null;
    try{ return {r:notes["s:"+id]=notes["s:"+id]||await get("sites/"+id+".json"),pub:false}; }catch{ return d?{r:d,pub:true}:null; }
  }
  const sitePub=(r,pos=true)=>({kind:"poi",name:r.name,nameToday:r.nameToday||"",what:r.what,period:r.period||"",today:r.today||"",attacks:r.attacks||[],position:pos&&r.position||null,positionNote:r.positionNote||"",...pub(r)});
  async function publishSite(id,r){ await S.db.doc("rules/poi-"+id).set(sitePub(r)); }
  async function publishAll(btn){
    const l=Object.entries(ix.sites||{}).filter(([k,s])=>["strong","moderate"].includes(s.rating)&&!(siteDoc(k)?.researched>=s.on)); let n=0,bad=0; btn.disabled=true;
    for (const [k] of l){ try{ const r=await get("sites/"+k+".json"); await publishSite(k,r); n++; }catch{ bad++; } btn.textContent=`${n} of ${l.length}…`; }
    toast(`${n} facilities published.${bad?` ${bad} failed.`:""}`); panel();
  }
  function siteFacts(r){
    const row=(l,t)=>t?`<span><b>${l}:</b> ${esc(t)}</span>`:"";
    return row("Name today",r.nameToday)+row("In use",r.period)+row("Today",r.today)+((r.attacks||[]).length?`<span><b>Attacks on this site:</b></span>${r.attacks.map(a=>`<span><span class="mono hint">${esc(a.date)}</span> ${esc(a.text)} ${(a.sources||[]).map(n=>`<sup>[${+n}]</sup>`).join("")}</span>`).join("")}`:"");
  }

  function body(r){
    const S=r.sources||[], g={}; S.forEach(s=>(g[s.tier]=g[s.tier]||[]).push(s));
    return `<div class="meta-line">${pill(r.rating)}<span class="hint">${esc(r.why)}</span></div><span>${esc(r.short)}</span>
      <details><summary class="hint">Long version</summary><div style="margin-top:6px">${long(r.long)}</div></details>
      ${(r.disagreements||[]).length?`<span><b>Where sources disagree:</b> ${r.disagreements.map(esc).join(" ")}</span>`:""}
      <details ${S.length<4?"open":""}><summary class="hint">Sources (${S.length}), best first</summary>${Object.keys(TIER).filter(t=>g[t]).map(t=>`<div class="group" style="gap:4px;margin-top:6px"><span class="lbl">${t} · ${TIER[t]}</span>${g[t].map(s=>`<span>[${s.n}] ${web(s.url)?`<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>`:esc(s.title)}${s.page?", p. "+esc(s.page):""} <span class="hint">${esc(s.publisher)}${s.supports?" · "+esc(s.supports):""}</span></span>`).join("")}</div>`).join("")}</details>
      <span class="hint">Researched by an AI agent on ${esc(r.researched)}. Check the sources before you rely on it.</span>`;
  }
  const pub=r=>({short:r.short,long:r.long,rating:r.rating,why:r.why,disagreements:r.disagreements||[],sources:r.sources,researched:r.researched});
  async function save(e,upd){ const cur=S.events.find(x=>x._id===e._id)||e, base=TL.raw(cur); ["_id","_static","_members","_merged","_mine"].forEach(k=>delete base[k]); await S.db.doc("events/"+e._id).set({...base,...upd,editedAt:new Date().toISOString()}); }

  /* inside the event window */
  async function event(e){
    const box=$("#rs-ev"); if(!box||!e?._id) return;
    if (e.research){ box.innerHTML=`<div class="find"><b>Research</b>${body(e.research)}</div>`; if(!KHM.isOwner) return; }
    if (!KHM.isOwner) return; await load(); const k=noteOf(e); if(!k||!box.isConnected) return;
    if (e.research&&e.research.researched>=ix.notes[k].on) return;
    let r=notes[k]; try{ r=r||(notes[k]=await get("notes/"+k+".json")); }catch{ return; } if(!box.isConnected) return;
    if(typeof XC!=="undefined") XC.render(e,r);
    const real=(e._members||[e]).map(m=>S.events.find(x=>x._id===m._id)).filter(Boolean), sg=(r.suggestions||[]).filter((s,i)=>!hid.has(k+"#"+i));
    box.innerHTML=`<div class="find" style="border-left:3px solid var(--sel)"><b>Research <span class="hint">only you see this until you publish it</span></b>${body(r)}
      ${sg.map(s=>{ const i=r.suggestions.indexOf(s); return `<div class="find"><b>Suggested ${esc({location:"position",date:"date",targetType:"target type",summary:"summary",aircraftCount:"number of aircraft"}[s.field]||s.field)}</b><span>${s.field==="location"?`${s.lat.toFixed(4)}, ${s.lon.toFixed(4)} (${esc(s.precision)}), ${km(e.lat,e.lon,s.lat,s.lon).toFixed(1)} km from the present point`:esc(s.to)}</span><span class="hint">${esc(s.why)} ${(s.sources||[]).map(n=>`[${+n}]`).join(" ")}</span><div class="row"><button class="btn" data-rsok="${i}">Accept</button><button class="btn" data-rsno="${i}">Reject</button></div></div>`; }).join("")}
      <div class="row"><button class="btn primary" id="rs-pub">Publish this research</button><span class="hint" id="rs-msg" role="status"></span></div></div>`;
    const say=t=>{ const m=$("#rs-msg"); if(m) m.textContent=t; };
    $("#rs-pub").onclick=async ev=>{ ev.target.disabled=true; try{ for(const m of real) await save(m,{research:pub(r)}); say("Published. Visitors can read it now."); panel(); }catch{ say("Could not be saved."); ev.target.disabled=false; } };
    box.querySelectorAll("[data-rsno]").forEach(b=>b.onclick=()=>{ hide(k+"#"+b.dataset.rsno); event(e); });
    box.querySelectorAll("[data-rsok]").forEach(b=>b.onclick=async()=>{ const s=r.suggestions[+b.dataset.rsok]; b.disabled=true;
      const u=s.field==="location"?{lat:s.lat,lon:s.lon,locPrecision:s.precision,locNote:"Position from research: "+s.why}:{[s.field]:s.field==="aircraftCount"?+s.to:s.to};
      try{ for(const m of real) await save(m,u); hide(k+"#"+b.dataset.rsok,true); b.closest(".find").innerHTML=`<span class="hint">Accepted and saved.</span>`; }catch{ say("Could not be saved."); b.disabled=false; } });
  }

  /* panel in the Area tab, owner only */
  function panel(){
    const g=$("#rsctl"); if(!g||!KHM.isOwner) return;
    if (err||!ix){ g.innerHTML=`<span class="hint">${err?"No results could be loaded yet.":"Loading…"}</span>${err?`<button class="btn" id="rs-re" style="width:max-content">Try again</button>`:""}`; if($("#rs-re")) $("#rs-re").onclick=()=>load(); return; }
    const have=new Set(S.events.map(e=>e._id)), N=Object.entries(ix.notes), open=N.filter(([k,n])=>!hid.has(k)&&!n.ids.some(i=>S.events.find(e=>e._id===i)?.research)), fresh=neu.filter(e=>!have.has(e.id)&&!hid.has(e.id));
    const wait=Object.entries(ix.sites||{}).filter(([k,s])=>["strong","moderate"].includes(s.rating)&&!(siteDoc(k)?.researched>=s.on)).length;
    g.innerHTML=`<span class="hint">${N.length} of ${ix.groups.toLocaleString("en-GB")} attacks and actions researched. Last update ${new Date(ix.updated).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"})}.</span>
      ${ix.nsites?`<span class="hint">${Object.keys(ix.sites||{}).length} of ${ix.nsites.toLocaleString("en-GB")} historical targets described. Tap a target on the map to read it.</span>${wait?`<button class="btn" id="rs-c">Publish ${wait} supported target descriptions</button>`:""}`:""}
      <button class="btn" id="rs-ag">Research agents: what they collected and when</button>${hiddenCount()?`<button class="btn" id="rs-un">Show ${hiddenCount()} rejected results again</button>`:""}<button class="btn" id="rs-a">Research to check (${open.length})</button><button class="btn" id="rs-b">New events found (${fresh.length})</button>`;
    if ($("#rs-c")) $("#rs-c").onclick=e=>confirmDlg("Publish all target descriptions rated well or partly supported? Visitors can then read them with their sources. Weak and disputed ones stay with you.",()=>publishAll(e.target),"Publish");
    $("#rs-ag").onclick=()=>AGENTS.open();
    if ($("#rs-un")) $("#rs-un").onclick=()=>{ const n=restoreHidden(); toast(`${n} results are back in your lists.`); };
    $("#rs-a").onclick=()=>listNotes(open); $("#rs-b").onclick=()=>listNew(fresh);
  }
  const show=(t,h,f="")=>{ $("#ms-title").textContent=t; $("#ms-body").innerHTML=h; $("#ms-foot").innerHTML=f; openModal("#m-source"); };
  function listNotes(l){
    l=[...l].sort((a,b)=>String(b[1].on).localeCompare(String(a[1].on))); show("Research to check",l.slice(0,100).map(([k,n])=>`<div class="find"><b>${esc(n.date)} · ${esc(n.place)}</b><div class="meta-line">${pill(n.rating)}<span class="hint">${n.nsrc} sources${n.sugg?` · ${n.sugg} suggestion${n.sugg>1?"s":""}`:""}</span></div><span>${esc(n.short)}</span><div class="row"><button class="btn" data-rn="${esc(k)}">Open the event</button></div></div>`).join("")||`<div class="empty">Nothing to check.</div>`);
    $("#ms-body").querySelectorAll("[data-rn]").forEach(b=>b.onclick=()=>{ const n=ix.notes[b.dataset.rn], e=S.events.find(x=>n.ids.includes(x._id)); if(e) openSource(e); else toast("This event is not on the map any more."); });
  }
  function listNew(l){
    show("New events found",l.slice(0,60).map(e=>`<div class="find" data-ne="${esc(e.id)}"><b>${esc(e.date)} · ${esc(e.place)}</b><span>${esc(e.summary)}</span>${body(e)}<div class="row"><button class="btn primary" data-ny>Add to the map</button><button class="btn" data-nn>Reject</button></div></div>`).join("")||`<div class="empty">No new events are waiting.</div>`);
    $("#ms-body").querySelectorAll("[data-ne]").forEach(d=>{ const e=l.find(x=>x.id===d.dataset.ne);
      d.querySelector("[data-nn]").onclick=()=>{ hide(e.id); d.remove(); panel(); };
      d.querySelector("[data-ny]").onclick=async ev=>{ ev.target.disabled=true; const s=(e.sources||[])[0]||{};
        try{ await S.db.doc("events/"+e.id).set({date:e.date,place:e.place,lat:e.lat,lon:e.lon,locPrecision:e.locPrecision,missionClass:e.missionClass,targetType:e.targetType||"other",force:e.force||"",summary:e.summary,role:"unknown",sourceId:"research-agent",sourceUrl:web(s.url),sourceRef:s.title||"",research:pub(e)}); d.innerHTML=`<span class="hint">Added to the map.</span>`; setTimeout(panel,600); }catch{ ev.target.disabled=false; toast("Could not be saved."); } }; });
  }
  setTimeout(auth,2500);
  return {restoreHidden,hiddenCount,get ix(){ return ix; },get neu(){ return neu; },listNew,auth,event,load,panel,site,siteBrief,siteFacts,body,publishSite,_set(i,n,m){ ix=i; neu=n; Object.assign(notes,m); loading=Promise.resolve(); for(const [k,x] of Object.entries(ix.notes)){ x.ids.forEach(q=>byId.set(q,k)); byKey.set(key(x.date,x.place),k); } panel(); }};
})();
