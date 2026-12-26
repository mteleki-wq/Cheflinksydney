import {createPromoHandler} from './cheflink-promo-handler.js';
Deno.serve(createPromoHandler({env:{SUPABASE_URL:Deno.env.get('SUPABASE_URL'),SUPABASE_SERVICE_ROLE_KEY:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}}));
