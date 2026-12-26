/* Homepage discovery and optional chef setup guidance. No profile writes. */
(function(){
  'use strict';
  let config={}, samplePromise;
  const layouts={classic:['Classic','A clean, balanced gallery.'],magazine:['Magazine','An editorial layout with varied photo sizes.'],cinematic:['Cinematic','Large images with gentle scroll movement.'],story:['Chef’s Story','Photos and captions tell your story.']};
  const text=id=>(document.getElementById(id)?.value||'').trim();
  function array(v){if(Array.isArray(v))return v;try{const a=JSON.parse(v||'[]');return Array.isArray(a)?a:[];}catch{return [];}}
  function node(tag,cls,content){const n=document.createElement(tag);if(cls)n.className=cls;if(content)n.textContent=content;return n;}
  function options(id,values,label){const s=document.getElementById(id);if(!s)return;const current=s.value;const distinct=[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b));s.replaceChildren(new Option(label,''),...distinct.map(v=>new Option(v,v)));if(distinct.includes(current))s.value=current;}
  function syncHome(){
    const chefs=config.getChefs?.()||[];
    const cuisines=[...(window.__clCuisineList||[]),...chefs.flatMap(c=>array(c.cuisine))];
    if(!cuisines.length)document.querySelectorAll('#dir-cuisine option').forEach(o=>{if(o.value)cuisines.push(o.value);});
    options('home-cuisine',cuisines,'Any cuisine');options('home-location',chefs.map(c=>c.location),'Anywhere in Sydney');options('home-work',chefs.flatMap(c=>array(c.work_type)),'Any work type');
  }
  async function search(event){
    event.preventDefault();const selected={ 'dir-cuisine':text('home-cuisine'),'dir-location':text('home-location'),'dir-work':text('home-work') };
    const button=document.getElementById('home-search-submit');button.disabled=true;
    try{
      // Keep the existing directory and its filters as the single search destination.
      showPage('directory');await loadDirectory();clearDirFilters();
      for(const [id,value] of Object.entries(selected)){const s=document.getElementById(id);if(value&&![...s.options].some(o=>o.value===value))s.add(new Option(value,value));s.value=value;}
      renderDirectory();document.getElementById('dir-count').focus({preventScroll:true});
    }finally{button.disabled=false;}
  }
  function sampleChef(){
    return samplePromise ||= (async()=>{
      let owners=(config.getChefs?.()||[]).filter(c=>c.name?.toLowerCase()==='marc teleki');
      if(!owners.length){
        const r=await fetch(config.url+'/rest/v1/Chefs?select=photo_url,hero_url,gallery_urls,dishes&approved=eq.true&name=eq.Marc%20Teleki&limit=2',{headers:{apikey:config.key,Authorization:'Bearer '+config.key},signal:AbortSignal.timeout(12000)});
        if(!r.ok)throw new Error('Could not load the sample photographs.');owners=await r.json();
      }
      const photos=[];let portrait='';
      owners.forEach(c=>{portrait ||= c.photo_url||'';[c.hero_url,...array(c.gallery_urls),...array(c.dishes).map(d=>d.img)].filter(Boolean).forEach(src=>{if(!photos.includes(src))photos.push(src);});});
      if(!photos.length)throw new Error('Sample photographs are temporarily unavailable. You can still preview your own photos.');
      const shots=photos.slice(0,6);
      return {name:'Sample Chef',title:'Your name, your food, your story',photo_url:portrait,hero_url:shots[0],gallery_urls:shots,dishes:shots.map((img,i)=>({img,name:'Example dish '+(i+1),desc:'Use your own dish name and a short description to tell the story behind your cooking.'}))};
    })().catch(e=>{samplePromise=null;throw e;});
  }
  async function examples(trigger){
    const original=trigger.textContent;trigger.disabled=true;trigger.textContent='Loading examples…';
    const status=document.getElementById('home-example-status');if(status)status.textContent='';
    try{
      const sample=await sampleChef();const dialog=node('dialog','cl-examples');dialog.setAttribute('aria-label','Explore portfolio styles');
      const close=node('button','cl-example-close','Close examples');close.type='button';
      const heading=node('h2','','Find a style that feels like you');
      const intro=node('p','','These are sample presentations. Your photos and profile stay unchanged. Select a style to see it in action.');
      const choices=node('div','cl-example-choices');
      for(const [layout,[name,description]] of Object.entries(layouts)){
        const b=node('button','cl-example-style');b.type='button';b.dataset.exampleLayout=layout;
        const image=node('img');image.src=sample.hero_url;image.alt='Sample food photograph';image.loading='lazy';
        b.append(image,node('strong','',name),node('span','',description),node('span','cl-example-action','Preview this style ↗'));
        b.addEventListener('click',()=>ChefPortfolio.preview(sample,{layout,motion:true,cover:'soft-zoom'},b));choices.append(b);
      }
      dialog.append(close,heading,intro,choices);document.body.append(dialog);const overflow=document.body.style.overflow;
      dialog.addEventListener('close',()=>{dialog.remove();document.body.style.overflow=overflow;trigger.focus();},{once:true});close.addEventListener('click',()=>dialog.close());
      dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
      dialog.showModal();document.body.style.overflow='hidden';
    }catch(e){if(status)status.textContent=e.message;else alert(e.message);}
    finally{trigger.disabled=false;trigger.textContent=original;}
  }
  function initHome(value){config=value;syncHome();}
  function initSignup(value){
    config=value;
    const aside=document.getElementById('chef-setup-guide');if(!aside)return;
    const details=aside.querySelector('details');if(matchMedia('(max-width: 950px)').matches)details.open=false;
    const definitions=[
      ['portrait','A photo of you','A friendly portrait helps venues recognise you.',2,'photoGrid'],
      ['cover','A cover photograph','Your first dish photo becomes your portfolio cover.',2,'photoGrid'],
      ['intro','A short introduction','Add a one-line summary or a little about your cooking.',3,'summary'],
      ['dishes','A named dish','Give at least one dish photo a name.',2,'name_dish1'],
      ['experience','Your background','Add experience, qualifications or restaurants — or mark yourself as a graduate.',3,'years'],
      ['availability','Work preferences','Tell venues when you are available and the work types you want.',3,'availability']
    ];
    const list=aside.querySelector('.cl-checklist');
    definitions.forEach(([key,label,hint,step,id])=>{
      const li=node('li'),b=node('button','cl-check-item');b.type='button';b.dataset.check=key;
      const icon=node('span','cl-check-icon','○');icon.setAttribute('aria-hidden','true');
      const body=node('span');body.append(node('strong','',label),node('small','',hint));b.append(icon,body);
      b.addEventListener('click',()=>{value.goStep(step);const target=document.getElementById(id);target.scrollIntoView?.({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});if(target.matches('input,textarea'))target.focus({preventScroll:true});else target.querySelector('input')?.focus({preventScroll:true});});li.append(b);list.append(li);
    });
    function refresh(){
      if(!aside.isConnected)return;
      const state=value.getState();let count=0;
      list.querySelectorAll('button').forEach(b=>{const on=!!state[b.dataset.check];if(on)count++;b.dataset.complete=String(on);b.querySelector('.cl-check-icon').textContent=on?'✓':'○';b.setAttribute('aria-label',b.querySelector('strong').textContent+(on?' — added. Edit this section.':' — optional suggestion. Add this section.'));});
      document.getElementById('chef-check-count').textContent=count+' of 6';
      const meter=document.getElementById('chef-check-progress');meter.value=count;
      document.getElementById('chef-check-next').textContent=count===6?'Your portfolio has all six suggested details. Review it before submitting for approval.':'Add the details that suit you. These suggestions do not change what is required to submit.';
      const finished=document.getElementById('panelDone').classList.contains('show');aside.hidden=finished;
    }
    let queued=false;const schedule=()=>{if(queued||!aside.isConnected)return;queued=true;queueMicrotask(()=>{queued=false;refresh();});};
    document.querySelector('main').addEventListener('input',schedule);document.querySelector('main').addEventListener('change',schedule);
    document.querySelector('main').addEventListener('click',schedule);
    const observer=new MutationObserver(schedule);observer.observe(document.getElementById('photoGrid'),{subtree:true,attributes:true,attributeFilter:['class','src']});observer.observe(document.getElementById('stepBar'),{subtree:true,attributes:true,attributeFilter:['class']});
    aside.querySelector('#chef-setup-preview').addEventListener('click',e=>ChefPortfolio.preview(value.getChef(),value.presentation.get(),e.currentTarget));
    refresh();return {refresh};
  }
  window.ChefWelcome={initHome,syncHome,search,sampleChef,examples,initSignup};
})();
