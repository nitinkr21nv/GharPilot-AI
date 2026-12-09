import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: { code: 'ERR_UNAUTHORIZED', message: 'Not authenticated' } }, { status: 401 });
  }

  const { data: household } = await supabase
    .from('households')
    .select('id')
    .eq('owner_id', user.id)
    .limit(1)
    .maybeSingle();

  if (!household) {
    return NextResponse.json({ orders: [] });
  }

  const { data: orders, error } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .eq('household_id', household.id)
    .order('created_at', { ascending: false })
    .limit(30);

  if (error) {
    return NextResponse.json({ error: { code: 'ERR_ORDERS_FETCH', message: error.message } }, { status: 500 });
  }

  return NextResponse.json({ orders: orders ?? [] });
}

const OrderActionSchema = z.object({
  action: z.enum(['place', 'cancel']),
  basket_id: z.string().uuid().optional(),
  idempotency_key: z.string().min(8).max(120).optional(),
  order_id: z.string().uuid().optional(),
  reason: z.string().max(200).optional(),
});

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: { code: 'ERR_UNAUTHORIZED', message: 'Not authenticated' } }, { status: 401 });
  }

  const parsed = OrderActionSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: 'ERR_VALIDATION', message: parsed.error.message } }, { status: 400 });
  }

  const body = parsed.data;
  if (body.action === 'place') {
    if (!body.basket_id || !body.idempotency_key) {
      return NextResponse.json(
        { error: { code: 'ERR_VALIDATION', message: 'basket_id and idempotency_key required' } },
        { status: 400 }
      );
    }

    const { data, error } = await supabase.rpc('place_approved_order', {
      p_basket_id: body.basket_id,
      p_idempotency_key: body.idempotency_key,
      p_authorization_mode: 'manual_approval',
    });

    if (error) {
      return NextResponse.json({ error: { code: 'ERR_ORDER_RPC', message: error.message } }, { status: 400 });
    }
    return NextResponse.json({ order: data });
  }

  if (!body.order_id) {
    return NextResponse.json({ error: { code: 'ERR_VALIDATION', message: 'order_id required' } }, { status: 400 });
  }

  const { data, error } = await supabase.rpc('cancel_order', {
    p_order_id: body.order_id,
    p_reason: body.reason ?? 'Cancelled by household',
  });
  if (error) {
    return NextResponse.json({ error: { code: 'ERR_ORDER_RPC', message: error.message } }, { status: 400 });
  }
  return NextResponse.json({ cancelled: data });
}
