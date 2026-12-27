(function(){
  'use strict';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const list=v=>Array.isArray(v)?v:[];
  const validId=id=>/^(?:\d{1,15}|d\d+)$/.test(String(id));
  const link=id=>window.ChefSEO?.profilePath(id)||'/#chef='+encodeURIComponent(id);
  let saved=new Set(),persisted=true,requestId=null,requestBody=null,sending=false;
  try{const ids=JSON.parse(localStorage.getItem('cheflink-shortlist-v1')||'[]');if(Array.isArray(ids))saved=new Set(ids.filter(validId).map(String));}catch{persisted=false;}
  function experience(c){const years=Number(c.experience);return years>0?`${years} ${years===1?'year’s':'years’'} experience`:c.graduate?'New graduate':'';}
  function role(c){const t=(c.title||'').toLowerCase();return /pastry|pâtiss|baker/.test(t)?'Pastry & baking':/executive|head chef/.test(t)?'Head & executive chefs':/sous/.test(t)?'Sous chefs':/partie/.test(t)?'Chefs de partie':/commis|apprentice/.test(t)?'Commis & apprentices':/trainer|educator|teacher/.test(t)?'Trainers & educators':/cook/.test(t)?'Cooks':'Other chefs';}
  function saveButton(c){const on=saved.has(String(c.id));return `<button type="button" class="cl-save ${on?'is-saved':''}" data-chef-id="${esc(c.id)}" aria-pressed="${on}" aria-label="${on?'Remove':'Save'} ${esc(c.name)} ${on?'from':'to'} shortlist" onclick="ChefDiscovery.toggleSaved('${esc(c.id)}')">${on?'♥ Saved':'♡ Save'}</button>`;}
  function card(c){
    if(!validId(c.id))return '';
    const go=`href="${link(c.id)}" onclick="ChefDiscovery.openCard(event,'${c.id}')"`;
    return `<article class="chef-card cl-card">
      <div class="card-hero"><a class="cl-cover-link" ${go} aria-label="View ${esc(c.name)}’s portfolio">${c.hero_url?`<img src="${esc(c.hero_url)}" loading="lazy" decoding="async" alt="${esc(c.name)}’s cooking" onerror="this.style.display='none'">`:''}<div class="card-hero-overlay"></div></a>
      <div class="cl-card-badges">${c.graduate?'<span class="badge grad-badge">🎓 Graduate</span>':''}${c.featured?'<span class="badge badge-gold">Featured</span>':''}</div>${saveButton(c)}</div>
      <div class="card-body"><div class="card-top">${c.photo_url?`<img class="card-photo" src="${esc(c.photo_url)}" loading="lazy" alt="${esc(c.name)}">`:'<div class="card-photo cl-photo-fallback" aria-hidden="true">👨‍🍳</div>'}<div><a class="card-name cl-name-link" ${go}>${esc(c.name)}</a><div class="card-title">${esc(c.title)}</div></div></div>
      <div class="cl-card-cuisines">${list(c.cuisine).slice(0,3).map(x=>`<span class="tag">${esc(x)}</span>`).join('')}</div>
      <div class="card-meta">${c.location?`<span>📍 ${esc(c.location)}</span>`:''}${experience(c)?`<span>${esc(experience(c))}</span>`:''}</div>
      <p class="card-summary">${esc(c.summary||'Explore this chef’s experience and cooking.')}</p>
      <div class="cl-work-types">${list(c.work_type).slice(0,3).map(x=>`<span>${esc(x)}</span>`).join('')}</div>
      <div class="card-footer cl-card-footer"><span class="cl-availability"><span class="cl-dot ${(c.availability||'').toLowerCase().includes('immediate')?'is-immediate':''}"></span>${esc(c.availability||'Discuss availability')}</span><span class="cl-rate">${esc(c.rate||'Rate on enquiry')}</span></div>
      <a class="cl-view" ${go}>View portfolio <span aria-hidden="true">↗</span></a></div></article>`;
  }
  function populate(){
    const options={'dir-location':[...new Set(allChefs.map(c=>c.location).filter(Boolean))],'dir-role':[...new Set(allChefs.map(role))],'dir-work':[...new Set(allChefs.flatMap(c=>list(c.work_type)))]};
    const labels={'dir-location':'All locations','dir-role':'All chef roles','dir-work':'Any work type'};
    for(const [id,values] of Object.entries(options)){
      const el=document.getElementById(id);if(!el)continue;const selected=el.value;
      el.innerHTML=`<option value="">${labels[id]}</option>`+values.sort().map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('');el.value=selected;
    }
    syncSaved();
  }
  function matches(c){
    const val=id=>(document.getElementById(id)?.value||'').trim().toLowerCase();
    const s=val('dir-search'),cu=val('dir-cuisine'),av=val('dir-avail'),loc=val('dir-location'),r=val('dir-role'),w=val('dir-work');
    const text=[c.name,c.title,c.location,c.summary,c.availability,...list(c.cuisine),...list(c.work_type),...list(c.restaurants)].join(' ').toLowerCase();
    return (!s||s.split(/\s+/).every(term=>text.includes(term)))&&(!cu||list(c.cuisine).some(x=>x.toLowerCase()===cu))&&(!av||(c.availability||'').toLowerCase().includes(av))&&(!loc||(c.location||'').toLowerCase()===loc)&&(!r||role(c).toLowerCase()===r)&&(!w||list(c.work_type).some(x=>x.toLowerCase()===w))&&(!window.__gradOnly||c.graduate)&&(!window.__savedOnly||saved.has(String(c.id)));
  }
  function syncSaved(){
    const btn=document.getElementById('dir-saved-btn');if(btn){btn.textContent='♡ Shortlist ('+saved.size+')';btn.setAttribute('aria-pressed',String(!!window.__savedOnly));}
    document.querySelectorAll('.cl-save').forEach(b=>{const on=saved.has(b.dataset.chefId);b.classList.toggle('is-saved',on);b.setAttribute('aria-pressed',String(on));b.textContent=on?'♥ Saved':'♡ Save';const c=allChefs.find(x=>String(x.id)===b.dataset.chefId);b.setAttribute('aria-label',(on?'Remove ':'Save ')+(c?.name||'chef')+(on?' from shortlist':' to shortlist'));});
    const hint=document.getElementById('cl-shortlist-hint');if(hint)hint.textContent=persisted?'Your shortlist stays in this browser. No restaurant account needed.':'Your shortlist is available for this visit.';
  }
  function toggleSaved(id){if(!validId(id))return;id=String(id);saved.has(id)?saved.delete(id):saved.add(id);try{localStorage.setItem('cheflink-shortlist-v1',JSON.stringify([...saved]));persisted=true;}catch{persisted=false;}syncSaved();if(window.__savedOnly)renderDirectory();}
  async function share(){
    if(!validId(currentPortfolioId))return;
    const url=new URL(link(currentPortfolioId),location.origin).href;
    const name=document.getElementById('pf-name').textContent;
    const out=document.getElementById('pf-share-status');out.textContent='';
    try{
      if(navigator.share){await navigator.share({title:name+' — ChefLink Sydney',url});out.textContent='Portfolio shared.';}
      else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);out.textContent='Portfolio link copied.';}
      else throw new Error('copy');
    }catch(e){if(e.name==='AbortError')return;const field=document.getElementById('pf-share-link');field.value=url;field.hidden=false;field.focus();field.select();out.textContent='Copy this link to share the portfolio.';}
  }
  function portfolio(c){
    document.getElementById('pf-bio').closest('.pf-section').hidden=!c.bio;
    document.getElementById('pf-restaurants').closest('.pf-section').hidden=!list(c.restaurants).length&&!c.qualifications;
    document.getElementById('pf-meta').innerHTML=[c.location?'📍 '+c.location:'',experience(c),c.rate].filter(Boolean).map(x=>`<span>${esc(x)}</span>`).join('');
    document.getElementById('pf-photo').alt=c.name||'Chef portrait';document.getElementById('pf-hero').alt=c.name?'Cooking by '+c.name:'';
    const shareLink=document.getElementById('pf-share-link');shareLink.hidden=true;document.getElementById('pf-share-status').textContent='';
    const save=document.getElementById('pf-save');save.innerHTML=saveButton(c);
  }
  async function openInquiry(id){
    showPage('inquiry',{prepared:true});
    const select=document.getElementById('i-chef');
    if(!allChefs.length)allChefs=await fetchApprovedChefs();
    select.innerHTML='<option value="">Choose a chef from the directory</option>'+allChefs.filter(c=>/^\d{1,15}$/.test(String(c.id))&&c.approved!==false).map(c=>`<option value="${c.id}">${esc(c.name)}${c.title?' — '+esc(c.title):''}</option>`).join('');
    if(id)select.value=String(id);
    document.getElementById('inq-success').style.display='none';document.getElementById('inq-form').style.display='block';
    document.getElementById('i-error').textContent='';syncRecipient();
  }
  function syncRecipient(){const s=document.getElementById('i-chef');const c=allChefs.find(c=>String(c.id)===s.value);document.getElementById('i-recipient').textContent=c?'Your enquiry will go directly to '+c.name+'.':'Select the chef you would like to contact.';}
  async function submit(event){
    event?.preventDefault();if(sending)return;
    const form=document.getElementById('inq-form');if(!form.reportValidity())return;
    const value=id=>document.getElementById(id).value.trim();
    const body={chef_id:value('i-chef'),business:value('i-biz'),contact:value('i-contact'),email:value('i-email'),phone:value('i-phone'),date:value('i-date'),time:value('i-time'),cuisine:value('i-cuisine'),work_type:value('i-work'),message:value('i-notes'),urgent:document.getElementById('i-urgent').checked,consent:document.getElementById('i-consent').checked,website:value('i-website')};
    const signature=JSON.stringify(body);if(signature!==requestBody){requestId=crypto.randomUUID();requestBody=signature;}
    const err=document.getElementById('i-error'),btn=document.getElementById('i-submit');err.textContent='';sending=true;btn.disabled=true;btn.textContent='Sending enquiry…';form.setAttribute('aria-busy','true');
    try{
      const response=await fetch(SUPABASE_URL+'/functions/v1/cheflink-enquiry',{method:'POST',headers:{apikey:SUPABASE_KEY,Authorization:'Bearer '+SUPABASE_KEY,'Content-Type':'application/json'},body:JSON.stringify({...body,request_id:requestId}),signal:AbortSignal.timeout(30000)});
      const data=await response.json().catch(()=>({}));
      if(!response.ok||data.accepted!==true)throw new Error(data.error||'Your enquiry could not be confirmed. Please try again.');
      form.style.display='none';document.getElementById('inq-success').style.display='block';
      document.getElementById('i-success-text').textContent='The email service has accepted your enquiry for '+(allChefs.find(c=>String(c.id)===body.chef_id)?.name||'your selected chef')+'. The chef can reply directly to your email. Please wait for their confirmation of availability.';
      document.getElementById('i-reference').textContent='Reference: '+data.reference;
      requestId=null;requestBody=null;form.reset();syncRecipient();
    }catch(e){err.textContent=e.name==='TimeoutError'?'We could not confirm delivery yet. Wait a minute, then try again with the same details.':e.message;err.focus();}
    finally{sending=false;btn.disabled=false;btn.textContent='Send enquiry';form.removeAttribute('aria-busy');}
  }
  async function adminEnquiries(){
    const area=document.getElementById('admin-enquiry-list');area.textContent='Loading enquiries…';
    try{const rows=await adminApi('cheflink_enquiries?select=id,chef_name,sender_email,payload,state,created_at,error&order=created_at.desc&limit=100',{method:'GET'});
      area.innerHTML=rows.length?rows.map(r=>`<article class="cl-enquiry"><div class="cl-enquiry-heading"><strong>${esc(r.payload.business)} → ${esc(r.chef_name)}</strong><span class="badge ${r.state==='accepted'?'badge-green':'badge-orange'}">${r.state==='accepted'?'Email accepted':r.state==='failed'?'Needs attention':'Processing'}</span></div><p class="cl-muted">${esc(new Date(r.created_at).toLocaleString('en-AU',{timeZone:'Australia/Sydney'}))} · Sydney time</p><p>${esc(r.payload.contact)} · <a href="mailto:${esc(r.sender_email)}">${esc(r.sender_email)}</a>${r.payload.phone?' · '+esc(r.payload.phone):''}</p><p>${[r.payload.date,r.payload.time,r.payload.work_type,r.payload.cuisine,r.payload.urgent?'Urgent':''].filter(Boolean).map(esc).join(' · ')}</p><p class="cl-message">${esc(r.payload.message)}</p>${r.error?`<p class="cl-error">${esc(r.error)}. Check delivery before following up.</p>`:''}<p class="cl-muted">Reference: ${esc(r.id)}</p></article>`).join(''):'<p>No enquiries yet. New venue enquiries will appear here.</p>';
    }catch{area.textContent='Could not load enquiries. Please check your admin sign-in and try again.';}
  }
  window.ChefDiscovery={esc,card,populate,matches,portfolio,share,openInquiry,syncRecipient,submit,adminEnquiries,toggleSaved,
    openCard(event,id){if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();openPortfolio(id);},
    toggleShortlist(){window.__savedOnly=!window.__savedOnly;syncSaved();renderDirectory();}
  };
})();
