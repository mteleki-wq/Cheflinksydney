/* Editable "Webescapade" section at the bottom of the homepage.
   Saved as JSON in site_settings key 'webescapade_promo'. Plain text only; links must be https://webescapade.com. */
const ChefPromo=(function(){
  'use strict';
  const KEY='webescapade_promo';
  const F=[ // [field, label, element id, max length, kind]
    ['kicker','Small heading above the title','pr-kicker',60,'text'],
    ['heading','Section heading','growth-heading',80,'text'],
    ['intro','Intro sentence','pr-intro',240,'area'],
    ['chefLabel','Chef card: small label','pr-chefLabel',50,'text'],
    ['chefTitle','Chef card: title','pr-chefTitle',90,'text'],
    ['chefDesc','Chef card: description','pr-chefDesc',300,'area'],
    ['chefBtn','Chef card: button words','pr-chefBtn',40,'text'],
    ['chefUrl','Chef card: link (picture and button)','',300,'url'],
    ['restLabel','Restaurant card: small label','pr-restLabel',50,'text'],
    ['restTitle','Restaurant card: title','pr-restTitle',90,'text'],
    ['restDesc','Restaurant card: description','pr-restDesc',300,'area'],
    ['restBtn','Restaurant card: button words','pr-restBtn',40,'text'],
    ['restUrl','Restaurant card: link (picture and button)','',300,'url'],
    ['note','Small note under the cards','pr-note',400,'area']
  ];
  const $=id=>document.getElementById(id);
  let defaults=null;
  const clean=s=>String(s==null?'':s).replace(/[<>]/g,'').trim();
  const sec=()=>$('grow-with-webescapade');
  function snapshot(){
    if(defaults||!sec())return;
    defaults={show:true};
    F.forEach(([k,,id,,kind])=>{
      if(kind==='url'){ defaults[k]=($(k==='chefUrl'?'pr-chefBtn':'pr-restBtn')||{}).href||''; }
      else defaults[k]=($(id)||{}).textContent||'';
    });
    defaults.chefUrl=base($('pr-chefBtn').href);defaults.restUrl=base($('pr-restBtn').href);
  }
  /* admin-facing URL without our tracking parameters */
  function base(h){try{const u=new URL(h);['utm_source','utm_medium','utm_campaign','utm_content'].forEach(x=>u.searchParams.delete(x));return u.href;}catch{return '';}}
  function safeUrl(v){
    try{const u=new URL(v);if(u.protocol!=='https:')return '';if(!/^(www\.)?webescapade\.com$/.test(u.hostname))return '';return u.href;}catch{return '';}
  }
  function tracked(url,aud){
    const u=new URL(url);
    if(!u.searchParams.has('utm_source')){u.searchParams.set('utm_source','cheflinksydney');u.searchParams.set('utm_medium','referral');u.searchParams.set('utm_campaign',aud+'_website');u.searchParams.set('utm_content','homepage');}
    return u.href;
  }
  function apply(d){
    snapshot(); if(!sec()||!defaults)return;
    const v=Object.assign({},defaults,d||{});
    sec().hidden=(d&&d.show===false);
    F.forEach(([k,,id,,kind])=>{ if(kind!=='url'&&$(id)) $(id).textContent=v[k]||defaults[k]; });
    [['chef','chefUrl'],['rest','restUrl']].forEach(([p,k])=>{
      const url=safeUrl(v[k])||defaults[k]; const aud=p==='chef'?'chef':'restaurant';
      const href=tracked(url,aud);
      $('pr-'+p+'Btn').href=href; $('pr-'+p+'Shot').href=href;
    });
  }
  async function load(){
    try{const raw=await dbGetSetting(KEY);apply(raw&&raw.trim()?JSON.parse(raw):null);}catch(e){console.warn('Webescapade section: keeping defaults',e.message);}
  }
  /* ---- admin ---- */
  function buildForm(){
    const box=$('pr-fields'); if(box.childElementCount)return;
    F.forEach(([k,label,,max,kind])=>{
      const w=document.createElement('div');w.style.marginBottom='14px';
      const l=document.createElement('label');l.htmlFor='pr-f-'+k;l.textContent=label;l.style.cssText='display:block;font-size:12px;font-weight:500;margin-bottom:5px';
      const i=document.createElement(kind==='area'?'textarea':'input');i.id='pr-f-'+k;i.className='inp';i.maxLength=max;if(kind==='area'){i.rows=3;i.style.resize='vertical';}if(kind==='url')i.placeholder='https://webescapade.com/…';
      w.append(l,i);box.append(w);
    });
  }
  async function loadForm(){
    buildForm(); snapshot(); msg('');
    let saved={}; try{const raw=await dbGetSetting(KEY);if(raw&&raw.trim())saved=JSON.parse(raw);}catch{}
    $('pr-f-show').checked=saved.show!==false;
    F.forEach(([k])=>{ $('pr-f-'+k).value=saved[k]||(defaults?defaults[k]:''); });
  }
  function msg(t,ok){const e=$('pr-msg');if(!e)return;e.textContent=t;e.style.color=ok?'#1e8449':'#c0392b';}
  async function save(){
    snapshot(); const d={show:$('pr-f-show').checked};
    for(const [k,label,,max,kind] of F){
      let v=clean($('pr-f-'+k).value).slice(0,max);
      if(kind==='url'&&v){const ok=safeUrl(v);if(!ok){msg(label+': the link must start with https://webescapade.com');return;}v=ok;}
      if(v&&v!==defaults[k])d[k]=v;
    }
    try{await dbSetSettingAuth(KEY,JSON.stringify(d));}catch(e){msg('Could not publish: '+e.message);return;}
    apply(d); msg('✓ Published. The homepage now shows this.',true);
  }
  async function resetAll(){
    if(!confirm('Reset this section to the original wording and links? This publishes immediately.'))return;
    try{await dbSetSettingAuth(KEY,'');}catch(e){msg('Could not reset: '+e.message);return;}
    apply(null); await loadForm(); msg('✓ Reset to the original.',true);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',load);else load();
  return {loadForm,save,resetAll};
})();
