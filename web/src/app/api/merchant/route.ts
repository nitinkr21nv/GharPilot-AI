import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';

async function requireMerchant(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: NextResponse.json({ error: { code: 'ERR_UNAUTHORIZED', message: 'Not authenticated' } }, { status: 401 }) };
  }

  const { data: profile } = await supabase.from('profiles').select('role, full_name').eq('id', user.id).maybeSingle();
  if (!profile || (profile.role !== 'merchant' && profile.role !== 'admin')) {
    return {
      error: NextResponse.json(
        { error: { code: 'ERR_FORBIDDEN', message: 'Merchant role required to access kirana console' } },
        { status: 403 }
      ),
    };
  }

  const { data: merchant } = await supabase
    .from('merchants')
    .select('*')
    .eq('owner_id', user.id)
    .limit(1)
    .maybeSingle();

  if (!merchant) {
    return {
      error: NextResponse.json(
        { error: { code: 'ERR_NOT_FOUND', message: 'No store assigned to this merchant account' } },
        { status: 404 }
      ),
    };
  }

  return { user, profile, merchant };
}

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const auth = await requireMerchant(supabase);
  if ('error' in auth && auth.error) return auth.error;

  const { merchant, user } = auth;
  const [productsRes, ordersRes] = await Promise.all([
    supabase.from('merchant_products').select('*').eq('merchant_id', merchant.id).order('category'),
    supabase
      .from('orders')
      .select('*, households(name, delivery_address), order_items(*)')
      .eq('merchant_id', merchant.id)
      .order('created_at', { ascending: false })
      .limit(40),
  ]);

  const orders = ordersRes.data ?? [];
  const products = productsRes.data ?? [];

  let activeRevenuePaise = 0;
  let deliveredCount = 0;
  let partialCount = 0;
  let pendingCount = 0;

  for (const o of orders) {
    if (o.status === 'pending_merchant') pendingCount += 1;
    if (o.status === 'partially_adjusted') partialCount += 1;
    if (o.status === 'delivered') deliveredCount += 1;
    if (!['rejected', 'cancelled'].includes(o.status)) {
      activeRevenuePaise += Number(o.total_paise);
    }
  }

  return NextResponse.json({
    user: { email: user.email },
    merchant,
    products,
    orders,
    analytics: {
      totalOrders: orders.length,
      pendingCount,
      deliveredCount,
      partialCount,
      activeRevenuePaise,
      lowStockCount: products.filter((p) => p.stock_qty <= 5 || !p.is_available).length,
    },
  });
}

const MerchantActionSchema = z.object({
  action: z.enum(['update_order', 'update_product', 'add_product']),
  order_id: z.string().uuid().optional(),
  order_action: z.enum(['confirm', 'partial_adjust', 'reject', 'pack', 'out_for_delivery', 'deliver']).optional(),
  unavailable_product_ids: z.array(z.string().uuid()).optional(),
  merchant_note: z.string().max(300).optional(),
  product_id: z.string().uuid().optional(),
  selling_price_inr: z.number().nonnegative().optional(),
  stock_qty: z.number().int().min(0).max(10000).optional(),
  is_available: z.boolean().optional(),
  sku: z.string().min(2).max(40).optional(),
  name: z.string().min(2).max(100).optional(),
  brand: z.string().min(1).max(60).optional(),
  category: z.string().min(2).max(60).optional(),
  unit_label: z.string().min(1).max(30).optional(),
  unit_grams_or_ml: z.number().int().positive().optional(),
  mrp_inr: z.number().nonnegative().optional(),
});

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const auth = await requireMerchant(supabase);
  if ('error' in auth && auth.error) return auth.error;

  const parsed = MerchantActionSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: 'ERR_VALIDATION', message: parsed.error.message } }, { status: 400 });
  }
  const body = parsed.data;

  if (body.action === 'update_order') {
    if (!body.order_id || !body.order_action) {
      return NextResponse.json(
        { error: { code: 'ERR_VALIDATION', message: 'order_id and order_action required' } },
        { status: 400 }
      );
    }

    const { data, error } = await supabase.rpc('merchant_update_order', {
      p_order_id: body.order_id,
      p_action: body.order_action,
      p_unavailable_product_ids: body.unavailable_product_ids ?? [],
      p_merchant_note: body.merchant_note ?? null,
    });

    if (error) {
      return NextResponse.json({ error: { code: 'ERR_MERCHANT_RPC', message: error.message } }, { status: 400 });
    }
    return NextResponse.json({ result: data });
  }

  if (body.action === 'update_product') {
    if (!body.product_id) {
      return NextResponse.json({ error: { code: 'ERR_VALIDATION', message: 'product_id required' } }, { status: 400 });
    }
    const updates: Record<string, unknown> = {};
    if (body.selling_price_inr !== undefined) updates.selling_price_paise = Math.round(body.selling_price_inr * 100);
    if (body.stock_qty !== undefined) updates.stock_qty = body.stock_qty;
    if (body.is_available !== undefined) updates.is_available = body.is_available;

    const { data: updated, error } = await supabase
      .from('merchant_products')
      .update(updates)
      .eq('id', body.product_id)
      .eq('merchant_id', auth.merchant.id)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: { code: 'ERR_INTERNAL', message: error.message } }, { status: 400 });
    }
    return NextResponse.json({ product: updated });
  }

  if (body.action === 'add_product') {
    if (!body.sku || !body.name || !body.brand || !body.category || !body.unit_label || body.selling_price_inr === undefined) {
      return NextResponse.json({ error: { code: 'ERR_VALIDATION', message: 'Missing required SKU fields' } }, { status: 400 });
    }
    const sellPaise = Math.round(body.selling_price_inr * 100);
    const mrpPaise = Math.round((body.mrp_inr ?? body.selling_price_inr) * 100);

    const { data: created, error } = await supabase
      .from('merchant_products')
      .insert({
        merchant_id: auth.merchant.id,
        sku: body.sku.toUpperCase(),
        name: body.name,
        brand: body.brand,
        category: body.category,
        unit_label: body.unit_label,
        unit_grams_or_ml: body.unit_grams_or_ml ?? 1000,
        mrp_paise: Math.max(mrpPaise, sellPaise),
        selling_price_paise: sellPaise,
        stock_qty: body.stock_qty ?? 15,
        is_available: true,
        dietary_tags: ['vegetarian'],
      })
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: { code: 'ERR_INTERNAL', message: error.message } }, { status: 400 });
    }
    return NextResponse.json({ product: created });
  }

  return NextResponse.json({ error: { code: 'ERR_VALIDATION', message: 'Invalid action' } }, { status: 400 });
}
