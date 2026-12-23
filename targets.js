/* KAMI Atlas – historical targets (points of interest) and the lists of further documents.
   Target data: The Bomber's Baedeker, 2nd edition 1944, digital edition IEG Mainz, CC BY-SA 4.0 (data/baedeker.json, README.md).
   Loaded after the main script in index.html and shares its helpers. */
"use strict";
var BK={t:null,refs:null,tag:"",sites:[],byId:new Map(),scan:{},failed:false}, POI=(()=>{
  const SQ='<rect x="1.5" y="1.5" width="21" height="21" rx="4"', DI='<rect x="4" y="4" width="16" height="16" rx="2.5" transform="rotate(45 12 12)"', CI='<circle cx="12" cy="12" r="10.5"';
  /* shape = kind of target (square: transport, diamond: energy and supply, circle: industry), colour and sign = type */
  const T={
    rail: {l:"Railway yards and stations",       c:"#37474f",s:SQ,g:'<path d="M8.5 5v14M15.5 5v14M6 8h12M6 12h12M6 16h12"/>'},
    shop: {l:"Railway repair shops",             c:"#8d6e63",s:SQ,g:'<path d="M7 17l6.2-6.2M12.2 8.2a3.4 3.4 0 0 1 4.6-2.6l-2 2 .4 1.6 1.6.4 2-2a3.4 3.4 0 0 1-4.6 4.4"/>'},
    port: {l:"Ports, locks and bridges",         c:"#1565c0",s:SQ,g:'<path d="M12 8v10M8.5 10.5h7M6.5 13.5c.4 3 2.6 4.5 5.5 4.5s5.1-1.5 5.5-4.5"/><circle cx="12" cy="6.4" r="1.6"/>'},
    power:{l:"Power stations and substations",   c:"#e0a100",s:DI,g:'<path d="M13 6l-4.5 7h3.2L11 18l4.8-7.2h-3.3z" fill="#fff" stroke="none"/>'},
    gas:  {l:"Gasworks and waterworks",          c:"#00838f",s:DI,g:'<path d="M12 6.5c2.6 3.2 3.8 5 3.8 6.8a3.8 3.8 0 0 1-7.6 0c0-1.800 1.200-3.600 3.800-6.800z" fill="#fff" stroke="none"/>'},
    oil:  {l:"Fuel plants and oil stores",       c:"#212121",s:DI,g:'<path d="M8.500 8v8c0 2.200 7 2.200 7 0V8"/><ellipse cx="12" cy="8" rx="3.500" ry="1.400"/><path d="M8.500 12c0 1.900 7 1.900 7 0"/>'},
    coal: {l:"Coal mines and coking plants",     c:"#6d4c41",s:DI,g:'<path d="M8 16l7-7M16 16L9 9M7.800 10.200l2.400-2.400M13.800 7.800l2.400 2.400"/>'},
    air:  {l:"Aircraft and engine factories",    c:"#5e35b1",s:CI,g:'<path d="M12 5.500c.8 0 1 .9 1 2v2.300l5 3v1.500l-5-1.500v3l1.500 1.200v1.100L12 17.500l-2.500.6V17l1.500-1.200v-3l-5 1.500v-1.500l5-3V7.500c0-1.100.2-2 1-2z" fill="#fff" stroke="none"/>'},
    arms: {l:"Engineering and arms factories",   c:"#c62828",s:CI,g:'<path d="M6 17V9.500l4 2.500V9.500l4 2.500V7h3.500v10z" fill="#fff" stroke="none"/>'},
    chem: {l:"Chemicals and explosives",         c:"#d81b60",s:CI,g:'<path d="M10 6h4M10.700 6v4.500L7.600 16c-.5 1 .1 1.800 1.100 1.800h6.600c1 0 1.600-.8 1.100-1.800l-3.100-5.500V6M9.200 14h5.600"/>'},
    metal:{l:"Iron, steel and metal works",      c:"#546e7a",s:CI,g:'<path d="M6 16l1.800-5h8.400l1.800 5z M9 11l1-3h4l1 3" fill="#fff" stroke="none"/>'},
    ship: {l:"Shipyards",                        c:"#0277bd",s:CI,g:'<path d="M5.500 13.500h13l-2 4h-9zM8.500 13V10h7v3M12 10V6.500"/>'},
    light:{l:"Textiles, rubber, food and other", c:"#7cb342",s:CI,g:'<path d="M12 6.500l5 2.700v5.600l-5 2.700-5-2.700V9.200zM7 9.200l5 2.700 5-2.700M12 11.900v5.600"/>'}
  };
  const K=Object.keys(T), PR={4:"1+",1:"1",2:"2",3:"3",0:"none"}, PRT={4:"Priority 1+: outstanding importance for the German war effort",1:"Priority 1: major plant in a major industry",2:"Priority 2: minor plant in a major industry, or major plant in a minor one",3:"Priority 3: relatively small importance",0:"No priority: little importance, or too little was known"};
  const rank=p=>({4:4,1:3,2:2,3:1}[p]||0);
  const st={on:false,types:new Set(K),pr:0,near:false};
  try{ const s=JSON.parse(localStorage.getItem("khm-poi")||"{}"); st.on=!!s.on; if(Array.isArray(s.types)) st.types=new Set(s.types.filter(k=>T[k])); st.pr=+s.pr||0; st.near=!!s.near; }catch{}
  const save=()=>{ try{ localStorage.setItem("khm-poi",JSON.stringify({on:st.on,types:[...st.types],pr:st.pr,near:st.near})); }catch{} };
  const icon=(k,cls="",soft=false)=>`<svg class="poi ${cls}" viewBox="0 0 24 24" aria-hidden="true">${T[k].s} fill="${T[k].c}" stroke="#fff" stroke-width="1.500"${soft?' stroke-dasharray="3 2.200"':""}/><g fill="none" stroke="#fff" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round">${T[k].g}</g></svg>`;
  const scan=p=>BK.scan[p]?"https://gutenberg-capture.ub.uni-mainz.de/histbuch/content/pageview/"+BK.scan[p]:null;

  /* ---------- how exact a position is ---------- */
  const popN=t=>+String(t.pop||"").replace(/[^\d]/g,"")||0;
  function err(x){ // rough radius in km inside which the real site should lie
    if (x.how==="d"||x.how==="o") return 2;
    const n=popN(x.town), r=n>=500000?10:n>=100000?6:n>=30000?4:3; return x.town.exact?r:r+6;
  }
  function placedText(x){
    if (x.how==="d") return `Placed at the centre of <b>${esc(x.by)}</b>, the suburb or place named in the entry. The works should be within about 2 km.`;
    if (x.how==="o") return `Calculated from the entry: “${esc(x.by)}”. Expect an error of about 2 km.`;
    return `The entry names no suburb or distance, so the sign stands at the centre of <b>${esc(x.town.name)}</b>. The real site can be anywhere in the town, up to about ${err(x)} km away.${x.town.exact?"":" The book gives this town only to the nearest few minutes of a degree."}`;
  }

  /* ---------- map ---------- */
  const layer=L.layerGroup(), ring=L.layerGroup();
  map.createPane("poi").style.zIndex=620;
  const pass=x=>st.types.has(x.k)&&(!st.pr||rank(x.p)>=st.pr)&&(!st.near||x.how!=="t");
  function draw(){
    layer.clearLayers(); if(!st.on||!BK.t||document.body.classList.contains("offshore")){ map.removeLayer(layer); map.removeLayer(ring); return; }
    layer.addTo(map); const z=map.getZoom(), b=map.getBounds().pad(.15), low=z<9, m=new Map();
    for (const x of BK.sites){ if(!pass(x)) continue; const la=low?x.town.lat:x.lat, lo=low?x.town.lon:x.lon; if(!b.contains([la,lo])) continue; const k=la+","+lo; (m.get(k)||m.set(k,[]).get(k)).push(x); }
    for (const [k,l] of m){ const [la,lo]=k.split(",").map(Number);
      if (low){ const n={}; l.forEach(x=>n[x.k]=(n[x.k]||0)+.3+rank(x.p)); const top=Object.entries(n).sort((a,c)=>c[1]-a[1])[0][0]; mk(la,lo,top,l,0,1,true); continue; }
      const by=new Map(); l.forEach(x=>(by.get(x.k)||by.set(x.k,[]).get(x.k)).push(x)); const g=[...by.entries()];
      if (g.length>1) L.circleMarker([la,lo],{pane:"poi",radius:2.500,color:"#fff",weight:1,fillColor:"#1c2220",fillOpacity:1,interactive:false}).addTo(layer);
      g.forEach(([t,q],i)=>mk(la,lo,t,q,i,g.length,false)); }
  }
  /* several types at one point stand in a circle around it, so that each can be tapped */
  function mk(la,lo,k,l,i,n,low){
    let dx=0,dy=0; if(n>1){ const R=n>8?38:n>4?29:21, a=i/n*2*Math.PI-Math.PI/2; dx=R*Math.cos(a); dy=R*Math.sin(a); }
    const sz=low?18:24; const m=L.marker([la,lo],{pane:"poi",keyboard:true,alt:T[k].l,icon:L.divIcon({className:"poimk"+(low?" lo":""),iconSize:[sz,sz],iconAnchor:[sz/2-dx,sz/2-dy],popupAnchor:[dx,dy-10],html:icon(k,low?"sm":"",l.every(x=>x.how==="t"))+(l.length>1&&!low?`<b>${l.length}</b>`:"")})});
    m.bindPopup(()=>pop(k,l,low),{maxWidth:320}); m.on("popupopen",e=>wire(e.popup.getElement())); m.addTo(layer);
  }
  function pop(k,l,low){
    const s=[...l].sort((a,b)=>rank(b.p)-rank(a.p)), names=[...new Set(l.map(x=>x.how==="d"?x.by:x.town.name))];
    return `<div class="pop"><h3>${esc(names.slice(0,2).join(", "))}</h3><span class="hint">${low?`${l.length} listed target${l.length>1?"s":""}. Zoom in to see them by type.`:esc(T[k].l)}</span>${s.slice(0,40).map(row).join("")}${s.length>40?`<span class="hint">First 40 of ${s.length}.</span>`:""}</div>`;
  }
  const row=x=>`<div class="bksite"><span class="poirow">${icon(x.k,"sm")}<b>${esc(x.n)}</b><button class="btn" data-poi="${esc(x.id)}">Read more</button></span><span class="hint">${x.p?`Priority ${PR[x.p]} · `:""}${x.how==="t"?"position: town centre only":x.how==="d"?"placed in "+esc(x.by):"placed from the text"} · p. ${x.pg}</span></div>`;
  const wire=root=>root?.querySelectorAll("[data-poi]").forEach(b=>b.onclick=()=>detail(BK.byId.get(b.dataset.poi)));

  /* ---------- details of one target ---------- */
  let full=null; const loadFull=()=>full||(full=fetch(V("data/baedeker_text.json")).then(r=>{ if(!r.ok) throw 0; return r.json(); }).catch(()=>{ full=null; return null; }));
  const quote=(t)=>{ const q=t.slice(0,150); const i=q.lastIndexOf(" "); return i>40?q.slice(0,i):q; };
  async function detail(x){
    if (!x) return; const R=err(x);
    $("#ms-title").textContent=x.n;
    const raids=S.events.filter(e=>e.lat!=null&&["heavy","medium","fighter-bomber"].includes(e.missionClass)&&(km(x.lat,x.lon,e.lat,e.lon)<=3||km(x.town.lat,x.town.lon,e.lat,e.lon)<=4)).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
    const rail=raids.filter(e=>/yard|rail|bridge/.test(e.targetType||"")).length;
    $("#ms-body").innerHTML=`<div class="meta-line">${icon(x.k,"sm")}<span class="pill">${esc(T[x.k].l)}</span><span class="hint">${esc(x.town.name)}${x.town.reg?", "+esc(x.town.reg):""}</span></div>
      <span class="hint">${PRT[x.p]}. The rating is from 1944 and is not a risk rating for ordnance.</span>
      <div class="find poitxt" id="poi-txt">${esc(x.t)||"The book gives no description."}</div>
      <div class="find"><b>How exact is the position?</b><span>${placedText(x)}</span><div class="row"><button class="btn" id="poi-show">Show on the map</button>${x.str?`<button class="btn" id="poi-str">Look for ${esc(x.str)} today</button>`:""}</div>${x.str?`<span class="hint" id="poi-sm">Street names have often changed since 1944, so check the result on a period map.</span>`:""}</div>
      <div class="find"><b>Recorded attacks on the town or within 3 km: ${raids.length}</b><span class="hint">Raids are often recorded at the town centre, so this does not prove that this site was hit.${x.k==="rail"&&rail?` ${rail} name a railway target.`:""}</span>${raids.slice(0,6).map((e,i)=>`<div class="row" style="flex-wrap:nowrap"><span class="mono hint">${esc(e.date)}</span><span style="flex:1">${esc(String(e.summary||"").slice(0,95))}</span><button class="btn" data-pr="${i}">Source</button></div>`).join("")}${raids.length>6?`<span class="hint">First 6. Select the area on the map to see all of them.</span>`:""}</div>`;
    $("#ms-foot").innerHTML=`<button class="btn primary" id="poi-doc">Open in the document, p. ${x.pg}</button>${scan(x.pg)?`<a class="btn" href="${scan(x.pg)}" target="_blank" rel="noopener">Scan of page ${x.pg} ↗</a>`:""}`;
    $("#poi-doc").onclick=()=>openDoc(x);
    $("#poi-show").onclick=()=>show(x);
    if ($("#poi-str")) $("#poi-str").onclick=()=>street(x);
    $("#ms-body").querySelectorAll("[data-pr]").forEach(b=>b.onclick=()=>openSource(raids[+b.dataset.pr]));
    openModal("#m-source");
    const f=await loadFull(), el=$("#poi-txt"); if(f&&f[x.id]&&el&&$("#ms-title").textContent===x.n){ el.textContent=f[x.id]; x.full=f[x.id]; }
  }
  async function openDoc(x){
    const f=await loadFull(), t=f?.[x.id]||x.t;
    openSource({_id:"poi-"+x.id,sourceId:"baedeker-1944",page:x.pg,quote:t?quote(t):x.n,date:"1944",place:x.town.name,summary:x.n+" · "+T[x.k].l,missionClass:"other",lat:null,lon:null});
    $("#ev-edit")?.remove(); $("#ms-flag")?.remove();
    const m=$("#ms-foot"), b=document.createElement("button"); b.className="btn"; b.textContent="‹ Back to the target"; b.onclick=()=>detail(x); m.prepend(b);
  }
  function show(x,p){
    $("#m-source").hidden=true; map.closePopup(); if(isPhone()) mview("map"); st.on=true; st.types.add(x.k); save(); panel(); draw();
    ring.clearLayers().addTo(map); const la=p?p[0]:x.lat, lo=p?p[1]:x.lon, r=p?.3:err(x);
    L.circle([la,lo],{radius:r*1000,color:T[x.k].c,weight:2,dashArray:"6 5",fillOpacity:.07,interactive:false}).addTo(ring);
    L.tooltip({permanent:true,direction:"top",offset:[0,-14]}).setLatLng([la,lo]).setContent(p?`${esc(x.str)} today, check on a period map`:`${esc(x.n)}, ± ${r} km`).addTo(ring);
    map.fitBounds(L.latLng(la,lo).toBounds(r*2400),{maxZoom:16});
    clearTimeout(st.rt); st.rt=setTimeout(()=>ring.clearLayers(),20000);
  }
  async function street(x){
    const m=$("#poi-sm"), b=$("#poi-str"); b.disabled=true; m.textContent="Searching OpenStreetMap…";
    const q=x.str.replace(/str\.?$/,"straße").replace(/Str\.?$/,"Straße").replace(/strasse$/i,s=>s[0]==="S"?"Straße":"straße"), city=x.town.name.replace(/\(.*?\)/g,"").replace(/frankfort/i,"Frankfurt").trim();
    try{
      const r=(await nominatim(q+", "+city)).map(o=>[+o.lat,+o.lon]).filter(o=>km(o[0],o[1],x.town.lat,x.town.lon)<=15);
      if (!r.length){ m.textContent=`No street with this name found near ${city} today. It may have been renamed.`; b.disabled=false; return; }
      show(x,r[0]);
    }catch{ m.textContent="The street search is not reachable right now."; b.disabled=false; }
  }

  /* ---------- panel in the Area tab ---------- */
  function panel(){
    const g=$("#poictl"); if(!g) return; if(BK.failed){ g.innerHTML=`<span class="hint">The targets could not be loaded. Reload the page to try again.</span>`; return; } if(!BK.t) return;
    const n={}; let dn=0,on=0; for(const x of BK.sites){ n[x.k]=(n[x.k]||0)+1; if(x.how==="d") dn++; if(x.how==="o") on++; } const pc=v=>Math.round(100*v/BK.sites.length);
    g.innerHTML=`<label class="chk"><input type="checkbox" id="poi-on" ${st.on?"checked":""}><b>Show targets on the map</b></label>
      <div class="row"><button class="btn chip" id="poi-all">All types</button><button class="btn chip" id="poi-none">None</button><button class="btn chip" id="poi-rail">Railway only</button><button class="btn chip" id="poi-ind">Factories only</button></div>
      ${K.map(k=>`<label class="chk"><input type="checkbox" data-pk="${k}" ${st.types.has(k)?"checked":""}>${icon(k,"sm")}<span>${T[k].l} <span class="mono hint">${n[k]||0}</span></span></label>`).join("")}
      <div class="row"><label class="hint" for="poi-pr">Priority in 1944</label><select id="poi-pr" style="flex:1;min-width:120px">${[[0,"All"],[1,"1+ to 3"],[2,"1+ to 2"],[3,"1+ and 1"],[4,"1+ only"]].map(([v,t])=>`<option value="${v}" ${st.pr===v?"selected":""}>${t}</option>`).join("")}</select></div>
      <label class="chk"><input type="checkbox" id="poi-near" ${st.near?"checked":""}>Only sites placed closer than town level</label>
      <span class="hint">Tap a sign to read the entry. <b>Position:</b> ${pc(dn)} % stand in the suburb named in the book, ${pc(on)} % come from a distance in the text (both about ± 2 km). The other ${100-pc(dn)-pc(on)} % stand at the town centre, up to 10 km off in large cities, and have a dashed edge.</span>
      <span class="hint">Source: <button class="src" id="poi-src">↗ The Bomber’s Baedeker, 1944</button>, digital edition IEG Mainz, CC BY-SA 4.0</span>`;
    const ch=()=>{ save(); draw(); };
    $("#poi-on").onchange=e=>{ st.on=e.target.checked; ch(); renderSoon(); };
    g.querySelectorAll("[data-pk]").forEach(i=>i.onchange=()=>{ i.checked?st.types.add(i.dataset.pk):st.types.delete(i.dataset.pk); if(i.checked) st.on=true; $("#poi-on").checked=st.on; ch(); });
    const set=l=>{ st.types=new Set(l); st.on=true; ch(); panel(); };
    $("#poi-all").onclick=()=>set(K); $("#poi-none").onclick=()=>{ st.types=new Set(); ch(); panel(); }; $("#poi-rail").onclick=()=>set(["rail","shop"]); $("#poi-ind").onclick=()=>set(["air","arms","chem","metal","ship","light"]);
    $("#poi-pr").onchange=e=>{ st.pr=+e.target.value; ch(); }; $("#poi-near").onchange=e=>{ st.near=e.target.checked; ch(); };
    $("#poi-src").onclick=()=>{ openSource({_id:"poi-src",sourceId:"baedeker-1944",page:1,date:"1944",place:"The Bomber’s Baedeker",summary:"Start of the guide",missionClass:"other",lat:null,lon:null}); $("#ev-edit")?.remove(); $("#ms-flag")?.remove(); };
  }
  let dt=null; map.on("moveend",()=>{ if(st.on){ clearTimeout(dt); dt=setTimeout(draw,60); } });
  async function search(q){ const src=S.sources["baedeker-1944"]; if(!src) return []; const p=await loadPages(src).catch(()=>[]), n=norm(q), o=[]; p.forEach((t,i)=>{ if(o.length<40&&norm(t).includes(n)) o.push({source_id:"baedeker-1944",page:i+1,title:src.title,body:t}); }); return o; }
  return {st,T,icon,rank,row,wire,draw,panel,detail,scan,save,search,err};
})();
window.POI=POI;

/* ---------- report section ---------- */
const BK_CRED=`<span class="hint">From The Bomber’s Baedeker, 2nd edition, 1944. Digital edition: Leibniz-Institut für Europäische Geschichte (IEG), <a href="https://doi.org/10.5281/zenodo.25542120" target="_blank" rel="noopener">doi.org/10.5281/zenodo.25542120</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>. Types and positions added by KAMI.</span>`;
async function loadGuide(){
  const [b,r]=await Promise.all(["data/baedeker.json","data/land_sources.json"].map(u=>fetch(V(u)).then(x=>x.json()).catch(()=>null)));
  if (b){ BK.scan=b.scan; BK.t=b.towns.map(a=>{ const t={id:a[0],name:a[1],lat:a[2],lon:a[3],exact:a[4]==="town",reg:a[5],pop:a[6],page:a[7],txt:a[8]};
      t.sites=a[9].map(s=>({id:t.id+"."+s[0],n:s[1],k:b.cats[s[2]],p:s[3],pg:s[4],how:s[5],lat:s[5]==="t"?t.lat:s[6],lon:s[5]==="t"?t.lon:s[7],by:s[8],str:s[9],t:s[10],town:t})).sort((x,y)=>POI.rank(y.p)-POI.rank(x.p));
      t.w=t.sites.reduce((s,x)=>s+POI.rank(x.p)+.2,0); return t; });
    BK.sites=BK.t.flatMap(t=>t.sites); BK.sites.forEach(x=>BK.byId.set(x.id,x)); }
  BK.refs=r||[]; BK.failed=!b; renderRefs(); POI.panel(); drawGuide(); renderSoon();
}
setTimeout(loadGuide,1500);
function drawGuide(){ POI.draw(); }

/* ---------- documents: open them, or let the owner load the PDF ---------- */
const loadedAs=s=>s.src&&S.sources[s.src]?s.src:Object.keys(S.sources).find(k=>{ const x=S.sources[k]; return (s.id&&x.libId===s.id)||(s.pdf&&x.externalUrl===s.pdf); });
function refCard(s){
  const have=loadedAs(s), b=have?`<span class="pill" style="color:var(--ok)">in your Sources</span>`:s.pdf&&KHM.isOwner&&S.canWrite?`<button class="btn" data-fetchdoc="${esc(s.id)}">Load into KAMI${s.mb?` · ${s.mb} MB`:""}</button>`:"";
  return `<div class="find"><b>${esc(s.title)}</b><span>${esc(s.gives)}</span><span class="hint">${esc(s.how)}</span><span class="meta-line"><span class="pill">${esc(s.rel||"Archive")}</span><span class="hint">${esc(s.holder)} · ${esc(s.access)}</span></span><div class="row">${b}<a class="src" style="width:max-content;text-decoration:none" href="${esc(s.url)}" target="_blank" rel="noopener">↗ Open</a></div></div>`;
}
document.addEventListener("click",async ev=>{
  const b=ev.target.closest("[data-fetchdoc]"); if(!b||b.disabled) return; const id=b.dataset.fetchdoc, d=[...(BK.refs||[]),...((typeof SEA!=="undefined"&&SEA._t.st.src)||[])].find(x=>x.id===id); if(!d) return;
  const label=b.textContent; b.disabled=true;
  try{
    b.textContent="Connecting…"; const r=await fetch("/api/fetchdoc?id="+encodeURIComponent(id),{headers:await KHM.authHeaders()});
    if (!r.ok){ const j=await r.json().catch(()=>({})); throw new Error(j.error||"The download failed ("+r.status+")."); }
    const total=+r.headers.get("x-doc-length")||0, rd=r.body.getReader(), parts=[]; let n=0;
    for(;;){ const {done,value}=await rd.read(); if(done) break; parts.push(value); n+=value.length; b.textContent=`${(n/1048576).toFixed(1)}${total?" of "+(total/1048576).toFixed(1):""} MB`; }
    if (total&&n<total) throw new Error("The download stopped early. Open the link and add the file by hand.");
    const f=new File(parts,id+".pdf",{type:"application/pdf"}); if(new TextDecoder("latin1").decode(await f.slice(0,1024).arrayBuffer()).indexOf("%PDF")<0) throw new Error("The server did not send a PDF. Open the link and add the file by hand.");
    f._meta={id,title:d.title,author:d.holder,url:d.pdf,kind:d.kind||"reference"};
    if ($("#m-upload").hidden){ resetUpload("add"); if(!running) queue=queue.filter(q=>q.status==="waiting"); }
    queue.push({file:f,status:"waiting"}); renderQueue(); openModal("#m-upload"); b.textContent="Ready to store";
  }catch(e){ b.textContent=label; b.disabled=false; toast(e.message||"The download failed.",6000); }
});

/* where the selection lies: a point (radius, map centre) or the bounds of a region */
const selPt=()=>{ const s=S.sel; if(s.type==="radius") return {lat:s.lat,lon:s.lon}; if(s.type==="region") return {lat:(s.bbox[1]+s.bbox[3])/2,lon:(s.bbox[0]+s.bbox[2])/2}; const c=map.getCenter(); return {lat:c.lat,lon:c.lng}; };
function refsHere(){
  const s=S.sel, c=selPt(), big=s.type==="region"&&s.feature.properties.iso&&!s.feature.properties.type, stn=s.type==="region"&&s.feature.properties.state||findFeature("admin1",c.lat,c.lon)?.properties.name||"";
  const near=x=>x.places.some(p=>inSel({lat:p[1],lon:p[2]})||km(c.lat,c.lon,p[1],p[2])<=(s.type==="radius"?s.r+8:8));
  return (BK.refs||[]).map(x=>({x,k:x.places.length?(near(x)?3:0):x.states?(!big&&stn&&x.states.split(",").includes(stn)?2:0):0})).filter(o=>o.k).sort((a,b)=>b.k-a.k).map(o=>o.x);
}
const refsGeneral=()=>(BK.refs||[]).filter(x=>!x.places.length&&!x.states&&/photos|air|ground|maps/.test(x.tags));
/* towns whose centre is in the area, or that have a site placed in it */
function guideTowns(){
  const s=S.sel; if(!BK.t) return [];
  return BK.t.map(t=>{ const d=s.type==="radius"?km(s.lat,s.lon,t.lat,t.lon):null, own=d!=null?d<=s.r+(t.exact?3:8):inSel(t), near=t.sites.filter(x=>x.how!=="t"&&inSel(x)); return {t,d,list:own?t.sites:near,part:!own}; }).filter(o=>o.list.length).sort((a,b)=>a.d!=null?a.d-b.d:b.t.w-a.t.w);
}
function guideSection(){
  let h=`<div class="sec" id="sec5"><h3><span class="n">+</span>Historical targets and documents <span class="de">Kriegswichtige Betriebe, Quellen</span></h3>`;
  if (!BK.refs) return h+`<div class="empty">Loading…</div></div>`;
  const A=guideTowns(), open=UIST.bk||{}, lim=S.sel.type==="radius"?6:12;
  if (BK.failed) h+=`<div class="empty">The target list could not be loaded. Reload the page to try again.</div>`;
  else if (!A.length) h+=`<div class="empty">No target in this area is listed. The 1944 guide only covers towns the British saw as important for war production.</div>`;
  else {
    const n={}; A.forEach(o=>o.list.forEach(x=>n[x.k]=(n[x.k]||0)+1));
    h+=`<span class="hint">What the British air staff listed as important in 1944. These are possible aiming points, not recorded attacks.</span><div class="meta-line">${Object.entries(n).sort((a,b)=>b[1]-a[1]).map(([k,q])=>`<span class="poirow" title="${esc(POI.T[k].l)}">${POI.icon(k,"sm")}<span class="mono">${q}</span></span>`).join("")}</div>`;
    h+=A.slice(0,lim).map(({t,d,list,part},i)=>`<details class="find" data-bk="${esc(t.id)}" ${open[t.id]??(i===0&&S.sel.type==="radius")?"open":""}><summary><b>${esc(t.name)}</b> <span class="mono hint">${list.length} target${list.length===1?"":"s"}${part?" placed in this area":d!=null?` · ${d.toFixed(1)} km`:""}</span></summary>${t.txt&&!part?`<span class="hint">${esc(t.txt)}</span>`:""}${list.slice(0,10).map(POI.row).join("")}${list.length>10?`<details><summary class="hint">${list.length-10} more</summary>${list.slice(10).map(POI.row).join("")}</details>`:""}</details>`).join("")+(A.length>lim?`<span class="hint">The ${lim} ${S.sel.type==="radius"?"nearest":"most important"} of ${A.length} towns. Choose a smaller area to see the others.</span>`:"");
    h+=`<div class="row"><button class="btn" id="bk-map">${POI.st.on?"Hide targets on the map":"Show targets on the map"}</button></div>`+BK_CRED;
  }
  const loc=refsHere(), gen=refsGeneral();
  return h+`<span class="lbl">Documents for this place</span>${loc.length?loc.map(refCard).join(""):`<div class="empty">No document in the list is specific to this place.</div>`}
    <details class="find" data-bk="_gen" ${open._gen?"open":""}><summary><b>Documents to check for any site in Germany</b> <span class="mono hint">${gen.length}</span></summary><div class="group" style="margin-top:8px">${gen.map(refCard).join("")}</div></details></div>`;
}
function wireGuide(){
  const s=$("#sec5"); if(!s) return; POI.wire(s);
  s.querySelectorAll("[data-bk]").forEach(d=>d.ontoggle=()=>{ (UIST.bk=UIST.bk||{})[d.dataset.bk]=d.open; });
  const b=$("#bk-map"); if(b) b.onclick=()=>{ POI.st.on=!POI.st.on; POI.save(); POI.panel(); drawGuide(); b.textContent=POI.st.on?"Hide targets on the map":"Show targets on the map"; if(POI.st.on&&isPhone()) mview("map"); };
}
const REF_TAGS={"":"All",load:"PDF ready to load",here:"For this area",photos:"Aerial photos",air:"Air raids",damage:"Damage",ground:"Ground fighting",ordnance:"Bombs and ammunition",industry:"Factories",maps:"Old maps",guide:"Guidelines"};
function renderRefs(){
  const g=$("#srcmore"); if(!g||!BK.refs) return; const l=BK.tag==="here"?refsHere():BK.tag==="load"?BK.refs.filter(s=>s.pdf):BK.refs.filter(s=>!BK.tag||s.tags.split(" ").includes(BK.tag));
  g.innerHTML=`<span class="hint">${KHM.isOwner?"“Load into KAMI” fetches the PDF from the publisher and puts it in the “Add documents” window, one document at a time. Archives and catalogues can only be opened.":"Where to look for more documents. The site owner can load the PDFs into KAMI."}</span><div class="row">${Object.entries(REF_TAGS).map(([k,t])=>`<button class="btn chip ${BK.tag===k?"on":""}" data-rt="${k}">${t}</button>`).join("")}</div>${l.map(refCard).join("")||`<div class="empty">No document in the list is specific to this place.</div>`}`;
  g.querySelectorAll("[data-rt]").forEach(b=>b.onclick=()=>{ BK.tag=b.dataset.rt; renderRefs(); });
}
