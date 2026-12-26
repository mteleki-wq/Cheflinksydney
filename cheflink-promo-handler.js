const origins=new Set(['https://cheflinksydney.com','https://www.cheflinksydney.com','https://webescapade.com','https://www.webescapade.com']);
const audiences=new Set(['chef','restaurant']),placements=new Set(['homepage','signup','chatbot','direct']);
const events=new Set(['promo_click','landing_view','example_open','builder_open','account_confirmed']);
export function createPromoHandler({env,fetch:request=globalThis.fetch,crypto:cryptoApi=globalThis.crypto}){
  return async req=>{
    const origin=req.headers.get('origin'),headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin'};
    if(origins.has(origin))Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type'});
    const result=(status,body)=>new Response(JSON.stringify(body),{status,headers});
    if(!origins.has(origin))return result(403,{error:'Origin not allowed.'});
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(req.method!=='POST')return result(405,{error:'Method not allowed.'});
    if(!env.SUPABASE_URL||!env.SUPABASE_SERVICE_ROLE_KEY)return result(503,{error:'Unavailable.'});
    let b;try{const s=await req.text();if(s.length>1200)return result(413,{error:'Payload too large.'});b=JSON.parse(s);}catch{return result(400,{error:'Invalid payload.'});}
    if(!b||!audiences.has(b.audience)||!placements.has(b.placement)||!events.has(b.event))return result(400,{error:'Invalid campaign event.'});
    let fingerprint=null;
    try{
      if(b.event==='account_confirmed'){
        if(!origin.includes('webescapade.com'))return result(403,{error:'Invalid source.'});
        const token=req.headers.get('authorization')||'';if(!token.startsWith('Bearer '))return result(401,{error:'Sign-in required.'});
        const r=await request(env.SUPABASE_URL+'/auth/v1/user',{headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:token},signal:AbortSignal.timeout(8000)});
        if(!r.ok)return result(401,{error:'Sign-in required.'});const user=await r.json();
        const since=Number(b.since),created=Date.parse(user.created_at),now=Date.now();
        if(!user.id||!user.email_confirmed_at||!Number.isFinite(since)||!Number.isFinite(created)||since>now||now-since>14*86400000||created<since-60000)return result(200,{recorded:false});
        const key=await cryptoApi.subtle.importKey('raw',new TextEncoder().encode(env.SUPABASE_SERVICE_ROLE_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']);
        const bytes=await cryptoApi.subtle.sign('HMAC',key,new TextEncoder().encode('cheflink-promo-account:'+user.id));fingerprint=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
      }
      const r=await request(env.SUPABASE_URL+'/rest/v1/rpc/cheflink_promo_record',{method:'POST',headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_audience:b.audience,p_placement:b.placement,p_event:b.event,p_conversion:fingerprint}),signal:AbortSignal.timeout(8000)});
      if(!r.ok)throw new Error('counter');return result(200,{recorded:await r.json()===true});
    }catch{return result(503,{error:'Counting unavailable.'});}
  };
}
