import { ResourceDecorator as Resource, ExecutionContext } from '@nitrostack/core';
import { getPublicSupabaseClient } from '../../common/supabase.js';

export class CatalogueResources {
  @Resource({
    uri: 'merchant://{merchantId}/catalogue',
    name: 'Merchant Live Catalogue',
    description: 'Live inventory, unit sizes, INR prices, and stock counts for a participating kirana merchant.',
    mimeType: 'application/json',
  })
  async getMerchantCatalogue(uri: string, ctx: ExecutionContext) {
    const match = uri.match(/^merchant:\/\/([^/]+)\/catalogue$/);
    const merchantId = match?.[1] ?? '11111111-1111-4111-8111-111111111111';
    ctx.logger.info('Reading merchant catalogue resource', { merchantId });

    const supabase = getPublicSupabaseClient();
    const { data: merchant } = await supabase
      .from('merchants')
      .select('id, store_name, locality, city, delivery_fee_paise, free_delivery_above_paise, min_order_paise, is_demo')
      .eq('id', merchantId)
      .eq('is_active', true)
      .maybeSingle();

    const { data: products } = await supabase
      .from('merchant_products')
      .select('id, sku, name, brand, category, unit_label, mrp_paise, selling_price_paise, stock_qty, is_available, dietary_tags, substitute_group')
      .eq('merchant_id', merchantId)
      .order('category', { ascending: true });

    return {
      contents: [
        {
          uri,
          mimeType: 'application/json',
          text: JSON.stringify({ merchant, products: products ?? [] }, null, 2),
        },
      ],
    };
  }
}
