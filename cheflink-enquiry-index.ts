import { createHandler } from './cheflink-enquiry-handler.js';
Deno.serve(createHandler({env:{
  SUPABASE_URL:Deno.env.get('SUPABASE_URL'),
  SUPABASE_SERVICE_ROLE_KEY:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
  RESEND_API_KEY:Deno.env.get('RESEND_API_KEY'),
  FROM_EMAIL:Deno.env.get('FROM_EMAIL')
}}));
