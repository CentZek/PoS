import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 200,
      headers: corsHeaders,
    });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    const { data: cashiers } = await supabaseAdmin
      .from('user_profiles')
      .select('id')
      .eq('role', 'cashier');

    const results = [];

    if (cashiers) {
      for (const cashier of cashiers) {
        const { error } = await supabaseAdmin.auth.admin.deleteUser(cashier.id);
        
        if (error) {
          results.push({
            id: cashier.id,
            success: false,
            error: error.message,
          });
        } else {
          results.push({
            id: cashier.id,
            success: true,
          });
        }
      }
    }

    return new Response(JSON.stringify({ 
      deleted: results.length,
      results 
    }), {
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json',
      },
    });
  } catch (error: any) {
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 400,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json',
        },
      }
    );
  }
});
