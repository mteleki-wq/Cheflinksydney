(function(){
  'use strict';
  const events=['promo_click','landing_view','example_open','builder_open','account_confirmed'];
  const labels={homepage:'Homepage',signup:'After chef signup',chatbot:'Chatbot',direct:'Direct campaign link'};
  function dayAgo(n){const d=new Date(Date.now()-n*86400000);const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Sydney',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d);return ['year','month','day'].map(k=>p.find(x=>x.type===k).value).join('-');}
  async function loadStats(){
    const status=document.getElementById('growth-report-status'),out=document.getElementById('growth-report');if(!out)return;
    status.textContent='Loading the last seven Sydney calendar days…';out.replaceChildren();
    try{
      const rows=await adminApi('cheflink_promo_daily?select=day,audience,placement,event,total&day=gte.'+dayAgo(6)+'&order=day.desc',{method:'GET'});
      const groups=new Map(),totals=events.map(()=>0);
      for(const row of rows){if(!['chef','restaurant'].includes(row.audience)||!events.includes(row.event))continue;const key=row.audience+':'+row.placement;if(!groups.has(key))groups.set(key,{audience:row.audience,placement:row.placement,counts:events.map(()=>0)});const i=events.indexOf(row.event);const count=Math.max(0,Number(row.total)||0);groups.get(key).counts[i]+=count;totals[i]+=count;}
      const table=document.createElement('table'),caption=document.createElement('caption');caption.textContent='Last 7 days · '+dayAgo(6)+' to '+dayAgo(0)+' · Sydney time';table.append(caption);
      const addRow=(parent,cells,heading=false)=>{const tr=document.createElement('tr');cells.forEach(s=>{const td=document.createElement(heading?'th':'td');if(heading)td.scope='col';td.textContent=String(s);tr.append(td);});parent.append(tr);};
      const head=document.createElement('thead');addRow(head,['Audience','Source','Promotion clicks','Landing views','Example opens','Builder opens','Confirmed new accounts'],true);table.append(head);
      const body=document.createElement('tbody');for(const r of [...groups.values()].sort((a,b)=>(a.audience+a.placement).localeCompare(b.audience+b.placement)))addRow(body,[r.audience==='chef'?'Chefs':'Restaurants',labels[r.placement]||r.placement,...r.counts]);table.append(body);
      const foot=document.createElement('tfoot');addRow(foot,['Total','',...totals]);table.append(foot);out.append(table);status.textContent=rows.length?'Updated. These are activity counts, not unique visitors.':'No referral activity recorded yet. Your report is ready.';
    }catch{status.textContent='The referral report could not load. Check your existing admin sign-in and try Refresh.';}
  }
  window.ChefGrowth={loadStats};
})();
