import { ToolDecorator as Tool, ExecutionContext, z } from '@nitrostack/core';
import { getSupabaseClient } from '../../common/supabase.js';

const searchCatalogueSchema = z.object({
  query: z.string().trim().max(80).optional().describe('Optional search keyword for product name or brand'),
  category: z.string().trim().max(60).optional().describe('Optional category filter such as Dairy or Pulses & Dals'),
  dietary_tag: z.string().trim().max(40).optional().describe('Optional dietary tag such as vegetarian or vegan'),
  max_price_inr: z.number().positive().optional().describe('Optional maximum selling price in INR'),
  in_stock_only: z.boolean().default(true).describe('Only return currently available in-stock products'),
  limit: z.number().int().min(1).max(50).default(15).describe('Maximum products to return'),
});

type SearchCatalogueInput = z.infer<typeof searchCatalogueSchema>;

function formatInr(paise: number): string {
  return `₹${(paise / 100).toFixed(2)}`;
}

export class CatalogueTools {
  @Tool({
    name: 'search_merchant_catalogue',
    description:
      'Search real participating local kirana catalogue products, live prices in INR/paise, stock levels, and dietary tags.',
    inputSchema: searchCatalogueSchema,
    examples: {
      request: {
        query: 'Atta',
        in_stock_only: true,
        limit: 5,
      },
      response: {
        source: 'supabase:gharpilot-ai',
        count: 2,
        items: [
          {
            sku: 'KIR-ATTA-5KG',
            name: 'Whole Wheat Chakki Atta',
            brand: 'Aashirvaad',
            unit_label: '5 kg',
            selling_price_paise: 28900,
            selling_price_inr: '₹289.00',
            stock_qty: 24,
          },
        ],
      },
    },
  })
  async searchMerchantCatalogue(input: SearchCatalogueInput, ctx: ExecutionContext) {
    ctx.logger.info('Searching merchant catalogue', {
      query: input.query ?? null,
      category: input.category ?? null,
      in_stock_only: input.in_stock_only,
    });

    const supabase = getSupabaseClient();
    let dbQuery = supabase
      .from('merchant_products')
      .select(
        'id, sku, name, brand, category, unit_label, unit_grams_or_ml, mrp_paise, selling_price_paise, stock_qty, is_available, dietary_tags, substitute_group, merchants!inner(id, store_name, locality, city, is_demo)'
      )
      .eq('merchants.is_active', true)
      .order('selling_price_paise', { ascending: true })
      .limit(input.limit);

    if (input.in_stock_only) {
      dbQuery = dbQuery.eq('is_available', true).gt('stock_qty', 0);
    }
    if (input.category) {
      dbQuery = dbQuery.ilike('category', `%${input.category}%`);
    }
    if (input.dietary_tag) {
      dbQuery = dbQuery.contains('dietary_tags', [input.dietary_tag.toLowerCase()]);
    }
    if (input.max_price_inr !== undefined) {
      dbQuery = dbQuery.lte('selling_price_paise', Math.round(input.max_price_inr * 100));
    }
    if (input.query) {
      const safeTerm = input.query.replace(/[%_,()]/g, '');
      if (safeTerm.length > 0) {
        dbQuery = dbQuery.or(`name.ilike.%${safeTerm}%,brand.ilike.%${safeTerm}%,category.ilike.%${safeTerm}%`);
      }
    }

    const { data, error } = await dbQuery;

    if (error) {
      ctx.logger.error('Supabase catalogue query failed', { error: error.message });
      throw new Error(`Catalogue lookup failed: ${error.message}`);
    }

    const items = (data ?? []).map((row: Record<string, any>) => ({
      id: row.id,
      sku: row.sku,
      name: row.name,
      brand: row.brand,
      category: row.category,
      unit_label: row.unit_label,
      mrp_paise: row.mrp_paise,
      selling_price_paise: row.selling_price_paise,
      selling_price_inr: formatInr(row.selling_price_paise),
      stock_qty: row.stock_qty,
      is_available: row.is_available,
      dietary_tags: row.dietary_tags,
      substitute_group: row.substitute_group,
      merchant: row.merchants,
    }));

    return {
      source: 'supabase:gharpilot-ai',
      count: items.length,
      items,
    };
  }
}
