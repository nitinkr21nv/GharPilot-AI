import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as { persona?: string };
    const persona = body.persona === 'merchant' ? 'merchant' : 'consumer';

    const supabase = await createSupabaseServerClient();

    if (persona === 'merchant') {
      const email = process.env.DEMO_MERCHANT_EMAIL;
      const password = process.env.DEMO_MERCHANT_PASSWORD;
      if (!email || !password) {
        return NextResponse.json(
          {
            error:
              'Demo merchant credentials are not provisioned in server env yet. Run scripts/provision-demo-auth.mjs with SUPABASE_SECRET_KEY or sign in with a merchant account.',
          },
          { status: 503 }
        );
      }
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 401 });
      }
      return NextResponse.json({ ok: true, persona: 'merchant', redirectTo: '/merchant' });
    }

    // Consumer demo: prefer isolated ephemeral visitor session if admin client is configured
    const admin = createSupabaseAdminClient();
    if (admin) {
      const visitorEmail = `demo-${crypto.randomUUID()}@gharpilot.app`;
      const visitorPassword = crypto.randomBytes(18).toString('base64url') + '!D9';
      const created = await admin.auth.admin.createUser({
        email: visitorEmail,
        password: visitorPassword,
        email_confirm: true,
        user_metadata: { full_name: 'Demo Household Visitor' },
      });

      if (!created.error && created.data.user) {
        const signInRes = await supabase.auth.signInWithPassword({
          email: visitorEmail,
          password: visitorPassword,
        });
        if (!signInRes.error) {
          const { error: cloneErr } = await supabase.rpc('clone_demo_household_for_user');
          if (cloneErr) {
            return NextResponse.json(
              { error: `Demo household setup failed: ${cloneErr.message}` },
              { status: 500 }
            );
          }
          return NextResponse.json({
            ok: true,
            persona: 'consumer',
            isolated: true,
            redirectTo: '/app',
          });
        }
      }
    }

    // Fallback to provisioned Priya demo account if configured in server env
    const email = process.env.DEMO_CONSUMER_EMAIL;
    const password = process.env.DEMO_CONSUMER_PASSWORD;
    if (!email || !password) {
      return NextResponse.json(
        {
          error:
            'Demo consumer credentials are not provisioned in server env yet. Sign up cleanly at /signup to create an isolated household, or run scripts/provision-demo-auth.mjs.',
        },
        { status: 503 }
      );
    }

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return NextResponse.json({ ok: true, persona: 'consumer', isolated: false, redirectTo: '/app' });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to start demo session' },
      { status: 500 }
    );
  }
}
