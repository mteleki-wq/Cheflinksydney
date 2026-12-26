import {createHandler} from './cheflink-guide-handler.js';
Deno.serve(createHandler({env:{SUPABASE_URL:Deno.env.get('SUPABASE_URL'),SUPABASE_SERVICE_ROLE_KEY:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),ANTHROPIC_API_KEY:Deno.env.get('ANTHROPIC_API_KEY'),CHEFLINK_CHAT_MODEL:Deno.env.get('CHEFLINK_CHAT_MODEL')}}));
