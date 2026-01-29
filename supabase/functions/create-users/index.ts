import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

interface CreateUserRequest {
  username: string;
  password: string;
  full_name: string;
  role: 'admin' | 'cashier';
}

function validateCashierUsername(username: string): { valid: boolean; message?: string } {
  const pattern = /^K\d+[ABC]$/;
  
  if (!pattern.test(username)) {
    return {
      valid: false,
      message: `Username must follow format: K{location}{shift}. Examples: K1A, K1B, K1C, K2A, K2B, K2C, etc.`
    };
  }
  
  return { valid: true };
}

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

    const { users }: { users: CreateUserRequest[] } = await req.json();
    const results = [];

    for (const userData of users) {
      if (userData.role === 'cashier') {
        const validation = validateCashierUsername(userData.username);
        if (!validation.valid) {
          results.push({
            username: userData.username,
            success: false,
            error: validation.message,
          });
          continue;
        }
      }

      const email = `${userData.username}@pos.local`;

      const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
        email: email,
        password: userData.password,
        email_confirm: true,
        user_metadata: {
          full_name: userData.full_name,
          role: userData.role,
        },
      });

      if (authError) {
        results.push({
          username: userData.username,
          success: false,
          error: authError.message,
        });
        continue;
      }

      if (authData.user) {
        const { error: profileError } = await supabaseAdmin
          .from('user_profiles')
          .update({
            email: email,
            role: userData.role,
            username: userData.username
          })
          .eq('id', authData.user.id);

        if (profileError) {
          results.push({
            username: userData.username,
            success: false,
            error: profileError.message,
          });
        } else {
          results.push({
            username: userData.username,
            success: true,
            id: authData.user.id,
          });
        }
      }
    }

    return new Response(JSON.stringify({ results }), {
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
