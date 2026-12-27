/* Uses the existing signed-in admin write path. No new public write endpoint. */
(function(){
  'use strict';
  const busy=new Set();
  function extension(chef,now=new Date()){
    const created=new Date(chef.created_at);
    if(!Number.isFinite(created.getTime())||created>now)throw Error('Check the profile creation date before granting access.');
    const target=new Date(now);target.setUTCFullYear(target.getUTCFullYear()+1);
    const days=Math.ceil((target-created)/86400000);
    const existing=Number(chef.trial_days);
    return Math.max(days,Number.isFinite(existing)?existing:7);
  }
  async function grant(id,button){
    id=String(id);if(busy.has(id)||!/^\d{1,15}$/.test(id))return;
    const status=document.getElementById('fc-admin-status');
    const notify=message=>{if(status)status.textContent=message;};
    busy.add(id);if(button)button.disabled=true;
    try{
      // Re-read the current record with the existing admin session, avoiding
      // overwriting another admin's longer extension or a newly paid account.
      const rows=await adminApi(TABLE+'?id=eq.'+id+'&select=id,name,created_at,trial_days,paid',{method:'GET'});
      const chef=Array.isArray(rows)&&rows.length===1?rows[0]:null;
      if(!chef)throw Error('Profile not found. Refresh the dashboard and try again.');
      if(chef.paid)throw Error('This profile is marked paid. Review it separately before changing access.');
      const days=extension(chef);
      const end=new Date(new Date(chef.created_at).getTime()+days*86400000);
      const date=end.toLocaleDateString('en-AU',{timeZone:'Australia/Sydney',day:'numeric',month:'short',year:'numeric'});
      if(!confirm('Confirm a founding place for '+chef.name+'?\n\nCheck your private register first: the campaign has 20 places.\n\nFree access will run until '+date+'. Existing longer access is preserved. Profile approval and payment records stay unchanged.\n\nAfter saving, record the place and email the chef their confirmation.'))return;
      const prior=chef.trial_days==null?'is.null':'eq.'+encodeURIComponent(chef.trial_days);
      const saved=await adminApi(TABLE+'?id=eq.'+id+'&or=(paid.is.false,paid.is.null)&trial_days='+prior+'&select=id,trial_days',{method:'PATCH',body:JSON.stringify({trial_days:days}),headers:{Prefer:'return=representation'}});
      if(!Array.isArray(saved)||!saved.some(r=>String(r.id)===id&&Number(r.trial_days)===days))throw Error('The update could not be confirmed. Refresh and check the profile before trying again.');
      const local=__dashChefs.find(c=>String(c.id)===id);if(local)local.trial_days=days;
      renderDashboard();notify('Access confirmed for '+chef.name+' until '+date+'. Record the place in your register and send the chef their dates. No email has been sent automatically.');
    }catch(error){notify(error.message||'Could not confirm access. Check the dashboard before retrying.');}
    finally{busy.delete(id);if(button)button.disabled=false;}
  }
  window.ChefFoundingAdmin={grant,extension};
})();
