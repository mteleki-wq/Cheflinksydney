(function(){
  'use strict';
  const MODES=['builtin','jotform','both','off'];
  const DEFAULT_WELCOME='Hello! I can help you explore chef profiles or guide you around ChefLink.';
  let options={},settings={mode:'builtin',daily_limit:60,welcome:DEFAULT_WELCOME,notes:''},root,panel,launcher,returnButton,log,form,input,status,sendButton,tabs;
  let history=[],busy=false,jotformActive=false,jotformMounted=false,controller,turn=0,initialized=false;
  function config(value){let x={};try{x=typeof value==='string'?JSON.parse(value):value||{};}catch{}return {mode:MODES.includes(x.mode)?x.mode:'builtin',daily_limit:Number.isInteger(Number(x.daily_limit))?Math.max(0,Math.min(500,Number(x.daily_limit))):60,welcome:String(x.welcome||DEFAULT_WELCOME).trim().slice(0,240)||DEFAULT_WELCOME,notes:String(x.notes||'').slice(0,3000)};}
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
  function redact(s){return String(s).replace(/\b(?:edit\s*)?pin\s*(?:is|:|=)?\s*\d{4,8}\b/gi,'[PIN removed]').replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,'[email omitted]');}
  function hideJotform(hide){document.body.classList.toggle('cl-jotform-hidden',hide);const host=document.getElementById('cl-ai-agent');if(host)host.style.display=hide?'none':'';}
  function mountJotform(){if(jotformMounted||!options.jotform)return;jotformMounted=true;if(options.mountJotform)options.mountJotform(options.jotform);}
  function syncVisibility(){
    if(!initialized)return;const hidden=!!options.isHidden?.();
    const guideOn=['builtin','both'].includes(settings.mode);
    root.hidden=hidden||!guideOn;launcher.hidden=jotformActive;returnButton.hidden=!jotformActive;
    const nativeOn=!hidden&&(settings.mode==='jotform'||settings.mode==='both'&&jotformActive)&&!!options.jotform&&!options.signup;
    hideJotform(!nativeOn);
    if(nativeOn)mountJotform();
    if(hidden){panel.hidden=true;launcher.setAttribute('aria-expanded','false');}
  }
  function open(){if(!initialized)return;jotformActive=false;syncVisibility();panel.hidden=false;launcher.setAttribute('aria-expanded','true');input.focus();}
  function close(){panel.hidden=true;launcher.setAttribute('aria-expanded','false');launcher.focus();}
  function switchJotform(){if(settings.mode!=='both'||!options.jotform||options.signup)return;jotformActive=true;panel.hidden=true;launcher.setAttribute('aria-expanded','false');syncVisibility();returnButton.focus();}
  function message(role,text){const box=el('div','cg-message cg-'+role);const name=el('span','cg-speaker',role==='user'?'You':'ChefLink Guide');const p=el('p','',text);box.append(name,p);log.append(box);log.scrollTop=log.scrollHeight;return box;}
  function action(link){
    const a=el('a','cg-link',link.label);a.href=link.url;
    if(['webchef','webrestaurant'].includes(link.key)){a.target='_blank';a.rel='noopener';a.dataset.wbAudience=link.key==='webchef'?'chef':'restaurant';a.dataset.wbPlacement='chatbot';}
    a.addEventListener('click',e=>{
      if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
      const url=new URL(a.href,location.href);if(url.origin!=='https://cheflinksydney.com'&&url.origin!==location.origin)return;
      if(!options.navigate)return;e.preventDefault();close();options.navigate(link);
    });return a;
  }
  function reply(data){
    const box=message('assistant',String(data.reply||'Please try asking about a chef profile or the website.'));
    const cards=el('div','cg-chefs');
    for(const c of (data.chefs||[]).slice(0,4)){
      if(!/^\d{1,15}$/.test(String(c.id)))continue;
      const card=el('article','cg-chef');card.append(action({label:c.name,url:'https://cheflinksydney.com/#chef='+c.id,key:'chef',chef_id:c.id}));
      const detail=[c.title,c.location,(c.cuisines||[]).slice(0,3).join(' · ')].filter(Boolean).join(' · ');card.append(el('p','',detail));
      if(c.availability)card.append(el('p','cg-availability','Availability: '+c.availability));if(c.rate)card.append(el('p','','Published rate: '+c.rate));cards.append(card);
    }
    if(cards.children.length)box.append(cards);
    const links=el('div','cg-links');
    for(const l of (data.links||[]).slice(0,3)){
      if(!l||typeof l.url!=='string')continue;let u;try{u=new URL(l.url);}catch{continue;}const local=u.origin==='https://cheflinksydney.com';const web=u.origin==='https://webescapade.com'&&((l.key==='webchef'&&u.pathname==='/site-builder/for-chefs/')||(l.key==='webrestaurant'&&u.pathname==='/site-builder/for-restaurants/'));if(!local&&!web)continue;links.append(action(l));
    }
    if(links.children.length)box.append(links);
    if(data.notice||data.engine==='guide')box.append(el('small','cg-source',data.notice||'Basic site guidance.'));
    else box.append(el('small','cg-source','AI answer using current public ChefLink information. Confirm details with the chef.'));
    log.scrollTop=log.scrollHeight;
  }
  async function ask(event,text){
    event?.preventDefault();if(busy)return;const question=(text||input.value).trim();if(!question)return;
    if(question.length>1200){status.textContent='Please ask a question of up to 1,200 characters.';return;}
    const context=options.context?.()||{};if(['admin','edit'].includes(context.page)||options.isHidden?.())return;
    const serial=++turn;message('user',question);input.value='';busy=true;sendButton.disabled=true;status.textContent='Checking current ChefLink information…';form.setAttribute('aria-busy','true');
    controller=new AbortController();const timer=setTimeout(()=>controller?.abort(),45000);
    try{
      const r=await fetch(options.url+'/functions/v1/cheflink-guide',{method:'POST',headers:{apikey:options.key,Authorization:'Bearer '+options.key,'Content-Type':'application/json'},body:JSON.stringify({message:redact(question),history:history.slice(-6).map(x=>({role:x.role,content:redact(x.content)})),page:context.page,chef_id:context.chef_id}),signal:controller.signal});
      const data=await r.json().catch(()=>({}));if(serial!==turn)return;
      if(!r.ok||!data.reply)throw new Error(data.error||'ChefLink Guide could not answer just now. Please try again.');
      reply(data);history.push({role:'user',content:question},{role:'assistant',content:data.reply});history=history.slice(-8);status.textContent='';
    }catch(e){if(serial!==turn)return;status.textContent=e.name==='AbortError'?'That is taking longer than expected. Your question is ready to retry.':e.message;input.value=question;}
    finally{clearTimeout(timer);if(serial===turn){busy=false;sendButton.disabled=false;form.removeAttribute('aria-busy');controller=null;input.focus();}}
  }
  function clear(){turn++;controller?.abort();controller=null;busy=false;sendButton.disabled=false;history=[];log.replaceChildren();message('assistant',settings.welcome);status.textContent='';input.value='';form.removeAttribute('aria-busy');}
  function build(){
    root=el('div','cg-widget');root.id='chef-guide';
    launcher=el('button','cg-launcher','✦ Ask ChefLink');launcher.type='button';launcher.setAttribute('aria-expanded','false');launcher.setAttribute('aria-controls','chef-guide-panel');launcher.addEventListener('click',()=>panel.hidden?open():close());
    returnButton=el('button','cg-return','← ChefLink Guide');returnButton.type='button';returnButton.hidden=true;returnButton.addEventListener('click',open);
    panel=el('section','cg-panel');panel.id='chef-guide-panel';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-label','ChefLink Guide');
    const header=el('div','cg-header');const title=el('div');title.append(el('h2','','ChefLink Guide'),el('p','','Chef discovery & website help'));
    const dismiss=el('button','cg-close','×');dismiss.type='button';dismiss.setAttribute('aria-label','Close ChefLink Guide');dismiss.addEventListener('click',close);header.append(title,dismiss);
    tabs=el('div','cg-tabs');const guide=el('button','','ChefLink Guide');guide.type='button';guide.setAttribute('aria-pressed','true');guide.addEventListener('click',open);const native=el('button','','Jotform assistant ↗');native.type='button';native.addEventListener('click',switchJotform);tabs.append(guide,native);
    log=el('div','cg-log');log.setAttribute('role','log');log.setAttribute('aria-label','ChefLink conversation');log.setAttribute('aria-live','polite');log.setAttribute('aria-relevant','additions');
    const prompts=el('div','cg-prompts');for(const q of ['Help me find a chef','How do I create a profile?','Photos and animation styles','How do enquiries work?']){const b=el('button','',q);b.type='button';b.addEventListener('click',()=>ask(null,q));prompts.append(b);}
    status=el('p','cg-status');status.setAttribute('role','status');
    form=el('form','cg-form');const label=el('label','cg-sr-only','Your question');label.htmlFor='chef-guide-question';input=el('textarea');input.id='chef-guide-question';input.rows=2;input.maxLength=1200;input.placeholder='Ask about a chef or how ChefLink works…';sendButton=el('button','','Send');sendButton.type='submit';form.append(label,input,sendButton);form.addEventListener('submit',ask);
    const footer=el('div','cg-footer');const reset=el('button','','New chat');reset.type='button';reset.addEventListener('click',()=>{clear();input.focus();});footer.append(el('small','','Messages are processed by AI. Keep your edit PIN private. This chat does not read your profile form.'),reset);
    panel.append(header,tabs,log,prompts,status,form,footer);panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();close();}});
    root.append(panel,launcher,returnButton);document.body.append(root);
  }
  function configure(value,jotform){
    if(value!==undefined)settings=config(value);if(jotform!==undefined){if(options.jotform!==jotform)jotformMounted=false;options.jotform=jotform;}
    jotformActive=false;tabs.hidden=settings.mode!=='both'||!options.jotform||options.signup;
    panel.hidden=true;launcher.setAttribute('aria-expanded','false');syncVisibility();
  }
  function init(value){if(!document?.body)return;options=value;if(!root)build();initialized=true;configure(value.settings,value.jotform||'');clear();}
  function adminValues(){return config({mode:document.getElementById('cg-admin-mode').value,daily_limit:document.getElementById('cg-admin-limit').value,welcome:document.getElementById('cg-admin-welcome').value,notes:document.getElementById('cg-admin-notes').value});}
  async function loadAdmin(){
    const rows=await dbGetSetting('chefguide_config');const cfg=config(rows);
    document.getElementById('cg-admin-mode').value=cfg.mode;document.getElementById('cg-admin-limit').value=cfg.daily_limit;document.getElementById('cg-admin-welcome').value=cfg.welcome;document.getElementById('cg-admin-notes').value=cfg.notes;
    const usage=document.getElementById('cg-admin-usage');usage.textContent='';
    try{const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Sydney',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const part=k=>parts.find(x=>x.type===k)?.value;const day=part('year')+'-'+part('month')+'-'+part('day');const stats=await adminApi('cheflink_chat_usage?select=requests&day=eq.'+day,{method:'GET'});usage.textContent=stats.reduce((n,r)=>n+Number(r.requests||0),0)+' AI requests today · Sydney time. Failed AI attempts also count toward the limit.';}catch{usage.textContent='Usage totals could not load. Your existing admin sign-in is required.';}
  }
  async function saveAdmin(){
    const out=document.getElementById('cg-admin-status'),limit=document.getElementById('cg-admin-limit');if(!limit.reportValidity())return;
    const button=document.getElementById('cg-admin-save');button.disabled=true;out.textContent='Saving assistant settings…';
    try{const next=adminValues();await dbSetSettingAuth('chefguide_config',JSON.stringify(next));configure(next,window.__aiAgentCode||'');out.textContent='Assistant settings saved for all visitors. Your Jotform embed is retained.';}
    catch{out.textContent='Could not save. Please check your admin sign-in and try again.';}
    finally{button.disabled=false;}
  }
  window.ChefGuide={init,config,configure,syncVisibility,loadAdmin,saveAdmin,open,close,clear};
})();
