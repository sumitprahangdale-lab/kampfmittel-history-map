/* KAMI Atlas – "Easy symbols" map: one shape per kind of event, outline for how exact, clusters instead of overlaps.
   Shape = what it was (circle heavy bombers, triangle medium and fighter-bombers, diamond ground fighting, plus other).
   Fill = how exact (solid ±1–2 km, hollow town only, dashed uncertain). 1944 targets stay outlined icons (targets.js).
   Loaded after the main script; uses its map, evLayer and helpers. The classic map is unchanged. */
"use strict";
var EASY=(()=>{
  const DEF={heavy:"#c2410c",medium:"#d98a1c",ground:"#5b3fa3",other:"#6b7280",halo:"#ffffff",text:"#1b2129",cl:"#ffffff"};
  let PAL={...DEF};
  let on=false; try{ on=localStorage.getItem("khm-mapmode")==="easy"; }catch{}
  const kindOf=l=>{ if(l[0].missionClass==="ground") return "ground"; const c=l.map(e=>e.missionClass);
    return c.includes("heavy")?"heavy":c.some(x=>x==="medium"||x==="fighter-bomber"||x==="fighter")?"medium":"other"; };
  const acc=e=>{ const r=precRank(e); return r>=3.5?"solid":r>=3?"hollow":"dashed"; };
  const sizeOf=(k,t)=>k==="heavy"?(t>=1000?26:t>=100?19:13):k==="ground"?15:k==="medium"?15:13;
  function shape(k,s,a,col,halo){
    const fill=a==="solid"?col:halo, dash=a==="dashed"?' stroke-dasharray="3 2.4"':"", sw=a==="solid"?1.6:2.4, st=a==="solid"?halo:col, h=s/2, i=h-1.5;
    const geo=k==="heavy"?`<circle cx="${h}" cy="${h}" r="${i}"/>`
      :k==="medium"?`<path d="M${h} 1.5L${s-1.5} ${s-2.5}H1.5Z" stroke-linejoin="round"/>`
      :k==="ground"?`<path d="M${h} 1.2L${s-1.2} ${h}L${h} ${s-1.2}L1.2 ${h}Z"/>`
      :`<path d="M${h} 2V${s-2}M2 ${h}H${s-2}" stroke-linecap="round"/>`;
    if (k==="other") return `<svg width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" aria-hidden="true"><g fill="none" stroke="${halo}" stroke-width="5">${geo}</g><g fill="none" stroke="${col}" stroke-width="2.6"${dash}>${geo}</g></svg>`;
    return `<svg width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" aria-hidden="true"><g fill="${fill}" stroke="${st}" stroke-width="${sw}"${dash}>${geo}</g></svg>`;
  }
  const icon=(k,s,a,sel)=>L.divIcon({className:"easymk"+(sel?" sel":""),iconSize:[s,s],iconAnchor:[s/2,s/2],html:shape(k,s,a,PAL[k],PAL.halo)});
  function clusterIcon(n,k){ const s=n>=100?42:n>=20?36:30;
    return L.divIcon({className:"easycl",iconSize:[s,s],iconAnchor:[s/2,s/2],html:`<span style="width:${s}px;height:${s}px;background:${PAL.cl};color:${PAL.text};box-shadow:0 0 0 4px ${PAL[k]}55,0 0 0 1.5px ${PAL[k]} inset">${n>999?Math.round(n/100)/10+"k":n}</span>`}); }
  const ORDER={other:1,ground:2,medium:3,heavy:4};

  function draw(){
    const z=map.getZoom(), B=map.getBounds().pad(.35), groups=new Map();
    for (const e of mergedVisible()){ if(!visible(e)||e.lat==null||(S.mapYear&&!e.date.startsWith(S.mapYear))) continue;
      if(!B.contains([e.lat,e.lon])) continue;
      const k=(e.missionClass==="ground"?"g":"a")+(e._mine?"m":"")+e.lat.toFixed(3)+","+e.lon.toFixed(3); (groups.get(k)||groups.set(k,[]).get(k)).push(e); }
    const items=[...groups.values()].map(l=>{ const k=kindOf(l), t=l.reduce((a,e)=>a+tonsOf(e),0); return {l,k,t,a:acc(l[0]),ll:[l[0].lat,l[0].lon]}; });
    const cell=z<8?64:z<10?52:z<12?40:0, out=[];
    if (cell){ const C=new Map();
      for (const it of items){ const p=map.project(it.ll,z), key=Math.floor(p.x/cell)+":"+Math.floor(p.y/cell); (C.get(key)||C.set(key,[]).get(key)).push(it); }
      for (const l of C.values()){ if(l.length<3){ out.push(...l); continue; }
        const n=l.reduce((a,it)=>a+it.l.length,0), dom=Object.entries(l.reduce((m,it)=>(m[it.k]=(m[it.k]||0)+it.l.length,m),{})).sort((a,b)=>b[1]-a[1])[0][0];
        const la=l.reduce((a,it)=>a+it.ll[0],0)/l.length, lo=l.reduce((a,it)=>a+it.ll[1],0)/l.length;
        const m=L.marker([la,lo],{icon:clusterIcon(n,dom),keyboard:true,title:`${n} events here, click to zoom in`,zIndexOffset:500});
        m.on("click",()=>map.flyToBounds(L.latLngBounds(l.map(it=>it.ll)).pad(.3),{maxZoom:Math.min(16,z+3),duration:.5}));
        m.addTo(evLayer); }
    } else out.push(...items);
    out.sort((a,b)=>ORDER[a.k]-ORDER[b.k]||a.t-b.t);
    for (const it of out){ const s=sizeOf(it.k,it.t);
      if (z>=13&&it.a!=="dashed"){ const r=(it.l[0]._tgt?.err||(it.l[0].locPrecision==="town"?3:1))*1000; L.circle(it.ll,{radius:r,color:PAL[it.k],weight:1,opacity:.35,fillColor:PAL[it.k],fillOpacity:.06,interactive:false}).addTo(evLayer); }
      const m=L.marker(it.ll,{icon:icon(it.k,s,it.a),keyboard:true,riseOnHover:true,zIndexOffset:ORDER[it.k]*100+Math.round(it.t/50),title:`${it.l[0].place} · ${it.l.length} event${it.l.length>1?"s":""}`});
      m.bindTooltip(`${esc(it.l[0].place)} · ${it.l.length} event${it.l.length>1?"s":""}${it.t?` · ${Math.round(it.t).toLocaleString("en-GB")} t`:""}`,{direction:"top",offset:[0,-s/2]});
      m.bindPopup(()=>popupHtml(it.l),{maxWidth:320}); m.on("popupopen",ev=>wireSrcButtons(ev.popup.getElement()));
      if (it.l[0]._mine) mineRing(it.ll);
      m.addTo(evLayer); }
    legendNote(cell?"Numbers = several events close together. Click a number to zoom in.":"");
  }
  function legendHtml(){
    const sw=(k,s,a)=>`<span style="display:inline-flex;width:28px;justify-content:center">${shape(k,s,a,PAL[k],PAL.halo)}</span>`;
    return `<details open><summary class="lbl">Legend · easy symbols</summary><div class="lgbody">
      <span class="row" style="gap:6px">${sw("heavy",13,"solid")}${sw("heavy",19,"solid")}${sw("heavy",26,"solid")}Heavy bombers: &lt; 100 t, 100–1,000 t, &gt; 1,000 t</span>
      <span class="row" style="gap:6px">${sw("medium",15,"solid")}Medium and fighter-bombers</span>
      <span class="row" style="gap:6px">${sw("ground",15,"solid")}Ground fighting</span>
      <span class="row" style="gap:6px">${sw("other",13,"solid")}Other events</span>
      <span class="lbl" style="margin-top:4px">How exact</span>
      <span class="row" style="gap:6px">${sw("heavy",15,"solid")}Target or site, ±1–2 km</span>
      <span class="row" style="gap:6px">${sw("heavy",15,"hollow")}Town only, ±3 km</span>
      <span class="row" style="gap:6px">${sw("heavy",15,"dashed")}Uncertain, check the source</span>
      <span class="hint">1944 targets are outlined square icons. Zoom in past level 13 to see each event's error circle.</span></div></details>`;
  }
  function set(v){ on=!!v; try{ localStorage.setItem("khm-mapmode",on?"easy":"classic"); }catch{} document.body.classList.toggle("easy",on);
    document.querySelectorAll("[data-mapmode]").forEach(b=>b.setAttribute("aria-pressed",String((b.dataset.mapmode==="easy")===on)));
    legend(); drawEvents(); if(window.POI){ POI.draw(); } }
  let mt=null; map.on("moveend",()=>{ if(!on) return; clearTimeout(mt); mt=setTimeout(drawEvents,80); });
  document.addEventListener("click",ev=>{ const b=ev.target.closest("[data-mapmode]"); if(b) set(b.dataset.mapmode==="easy"); });
  setTimeout(()=>{ document.body.classList.toggle("easy",on); document.querySelectorAll("[data-mapmode]").forEach(b=>b.setAttribute("aria-pressed",String((b.dataset.mapmode==="easy")===on))); if(on){ legend(); drawEvents(); window.POI&&POI.draw(); } },0);
  return {draw,legend:legendHtml,set,shape,get on(){ return on; },get pal(){ return PAL; },setPal(p){ PAL={...DEF,...(p||{})}; },DEF};
})();
