// No recipient address or service credentials are accepted from the browser.
export function createHandler({env, fetch: request = globalThis.fetch, crypto: cryptoApi = globalThis.crypto}) {
  const allowed = new Set(['https://cheflinksydney.com','https://www.cheflinksydney.com']);
  const email = v => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v) && !/[\r\n]/.test(v);
  const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function db(path, method, body) {
    const r=await request(`${env.SUPABASE_URL}/rest/v1/${path}`,{method,headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:`Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
    if(!r.ok) throw new Error('storage');
    return method==='POST' ? r.json() : null;
  }
  let senderPromise;
  function sender() {
    return senderPromise ||= (async()=>{
      const configured=(env.FROM_EMAIL||'').match(/<([^>]+)>/)?.[1] || env.FROM_EMAIL || '';
      const configuredEmail=configured.trim();
      // Use the verified sender domain already configured for this project's email service.
      const r=await request('https://api.resend.com/domains',{headers:{Authorization:`Bearer ${env.RESEND_API_KEY}`},signal:AbortSignal.timeout(8000)});
      if(r.ok){
        const d=await r.json(); const domains=(d.data||[]).filter(x=>x.status==='verified').map(x=>x.name);
        const domain=configuredEmail.split('@')[1]?.toLowerCase();
        if(email(configuredEmail)&&domains.some(x=>domain===x||domain?.endsWith('.'+x))) return configuredEmail;
        if(domains.length) return `bookings@${domains[0]}`;
        throw new Error('sender');
      }
      // A sending-only API key cannot list domains; the configured verified sender is used.
      if(email(configuredEmail)&&!configuredEmail.endsWith('@resend.dev')) return configuredEmail;
      throw new Error('sender');
    })().catch(e=>{senderPromise=null;throw e;});
  }
  return async function handle(req) {
    const origin=req.headers.get('origin');
    const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin'};
    if(allowed.has(origin)) Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, GET, OPTIONS'});
    const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers});
    if(origin&&!allowed.has(origin)) return reply(403,{error:'This website is not allowed.'});
    if(req.method==='OPTIONS') return new Response(null,{status:204,headers});
    if(!env.RESEND_API_KEY||!env.SUPABASE_SERVICE_ROLE_KEY||!env.SUPABASE_URL) return reply(503,{error:'Enquiries are temporarily unavailable. Please try again later.'});
    if(req.method==='GET') {
      try { await sender(); return reply(200,{ready:true}); }
      catch { return reply(503,{ready:false}); }
    }
    if(req.method!=='POST') return reply(405,{error:'Method not allowed.'});
    let p;
    try {
      if(Number(req.headers.get('content-length')||0)>16000) return reply(413,{error:'Please shorten your message.'});
      const raw=await req.text(); if(raw.length>16000) return reply(413,{error:'Please shorten your message.'});
      p=JSON.parse(raw);
    } catch { return reply(400,{error:'Please check your enquiry and try again.'}); }
    if(!p||typeof p!=='object'||p.website) return reply(400,{error:'Please check your enquiry and try again.'});
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(p.request_id||'')||!/^\d{1,15}$/.test(String(p.chef_id||''))) return reply(400,{error:'Please select a chef.'});
    const limits={business:120,contact:120,email:254,phone:40,date:10,time:100,cuisine:100,work_type:40,message:3000};
    const clean={};
    for(const [key,max] of Object.entries(limits)) {
      if(p[key]!=null && typeof p[key]!=='string') return reply(400,{error:'Please check your enquiry.'});
      clean[key]=(p[key]||'').trim();
      if(clean[key].length>max) return reply(400,{error:'Please shorten your '+key.replace('_',' ')+'.'});
    }
    clean.email=clean.email.toLowerCase(); clean.urgent=p.urgent===true;
    if(!clean.business||!email(clean.email)||!clean.message||p.consent!==true||/[\r\n]/.test(clean.business)) return reply(400,{error:'Please enter your business, a valid email and a message, and agree to share your details.'});
    if(clean.date&&(!/^\d{4}-\d{2}-\d{2}$/.test(clean.date)||Number.isNaN(Date.parse(clean.date))||new Date(clean.date).toISOString().slice(0,10)!==clean.date)) return reply(400,{error:'Please check the date.'});
    let row;
    try {
      const from=await sender();
      const key=await cryptoApi.subtle.importKey('raw',new TextEncoder().encode(env.SUPABASE_SERVICE_ROLE_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']);
      const ip=(req.headers.get('x-forwarded-for')||'unknown').split(',')[0].trim();
      const digest=await cryptoApi.subtle.sign('HMAC',key,new TextEncoder().encode('cheflink:'+ip));
      const fingerprint=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
      const reservation=await db('rpc/cheflink_reserve_enquiry','POST',{p_id:p.request_id,p_chef:Number(p.chef_id),p_payload:clean,p_fingerprint:fingerprint});
      if(reservation.action==='accepted') return reply(200,{accepted:true,reference:p.request_id});
      if(reservation.action==='limited') return reply(429,{error:'Too many enquiries. Please try again in an hour.'});
      if(reservation.action==='unavailable') return reply(409,{error:'This chef cannot receive enquiries right now. Please choose another profile.'});
      if(reservation.action==='processing') return reply(409,{error:'Your enquiry is still processing. Please wait a minute, then try again with the same details.'});
      if(reservation.action!=='send') return reply(409,{error:'Please refresh this page before starting a new enquiry.'});
      row=reservation.row;
      const fields=[['Chef',row.chef_name],['Business',clean.business],['Contact',clean.contact],['Email',clean.email],['Phone',clean.phone],['Date needed',clean.date],['Time',clean.time],['Cuisine',clean.cuisine],['Work type',clean.work_type],['Urgent',clean.urgent?'Yes — please confirm availability':''],['Message',clean.message]];
      const text=fields.filter(x=>x[1]).map(x=>`${x[0]}: ${x[1]}`).join('\n\n')+`\n\nReference: ${row.id}\nReply to this email to contact the venue directly. ChefLink is an independent portfolio platform; all work arrangements are agreed directly.`;
      const html=`<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#1c1c1c"><h1 style="color:#9b7e35">ChefLink Sydney</h1><h2>A venue would like to connect</h2>${fields.filter(x=>x[1]).map(x=>`<p><strong>${esc(x[0])}</strong><br><span style="white-space:pre-wrap">${esc(x[1])}</span></p>`).join('')}<hr><p>Reply to this email to contact the venue directly.</p><p style="font-size:12px">ChefLink is an independent portfolio platform. All work arrangements are agreed directly.<br>Reference: ${esc(row.id)}</p></div>`;
      const r=await request('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${env.RESEND_API_KEY}`,'Content-Type':'application/json','Idempotency-Key':`cheflink/${row.id}`},body:JSON.stringify({from:`ChefLink Sydney <${from}>`,to:[row.recipient],reply_to:clean.email,subject:`${clean.urgent?'Urgent: ':''}ChefLink enquiry from ${clean.business}`,text,html}),signal:AbortSignal.timeout(15000)});
      const result=await r.json().catch(()=>null);
      if(!r.ok||!result?.id) throw new Error('provider');
      await db(`cheflink_enquiries?id=eq.${row.id}`,'PATCH',{state:'accepted',provider_id:result.id,error:null,updated_at:new Date().toISOString()});
      return reply(200,{accepted:true,reference:row.id});
    } catch(e) {
      // A timed-out provider request can safely retry with the same provider idempotency key.
      if(row) try { await db(`cheflink_enquiries?id=eq.${row.id}`,'PATCH',{state:'failed',error:e?.message==='provider'?'Email provider did not accept the request':'Delivery could not be confirmed',updated_at:new Date().toISOString()}); } catch {}
      return reply(503,{error:'We could not confirm that your enquiry was sent. Your details are still here. Please wait a minute and try again.'});
    }
  };
}
