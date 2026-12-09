export function formatInr(paise: number): string {
  const safe = Math.round(Number.isFinite(paise) ? paise : 0);
  return `₹${(safe / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function resolveCategoryPhoto(name: string, category = '', sku = ''): string {
  const itemHay = `${name} ${sku}`.toLowerCase();
  if (/dahi|curd/.test(itemHay)) return '/images/cat-dahi.webp';
  if (/paneer|cottage\s*cheese/.test(itemHay)) return '/images/cat-paneer.webp';
  if (/milk|toned/.test(itemHay)) return '/images/cat-milk.webp';
  if (/mustard|oil|sunflower|groundnut/.test(itemHay)) return '/images/cat-mustard-oil.webp';
  if (/ghee|butter/.test(itemHay)) return '/images/cat-ghee.webp';
  if (/rice|basmati|sona|masoori|poha/.test(itemHay)) return '/images/cat-rice.webp';
  if (/atta|flour|wheat|maida|besan/.test(itemHay)) return '/images/cat-atta.webp';
  if (/dal|pulse|lentil|toor|moong|chana/.test(itemHay)) return '/images/cat-dal.webp';
  if (/lemon/.test(itemHay) && /dish|gel|clean|wash|liquid/.test(itemHay)) return '/images/cat-lemon-dishwash.webp';
  if (/dish|detergent|clean|soap|gel|wash|herbal|pril|vim/.test(itemHay)) return '/images/cat-homecare.webp';
  if (/tea|chai|coffee|brew/.test(itemHay)) return '/images/cat-tea-coffee.webp';
  if (/oat|cereal|muesli/.test(itemHay)) return '/images/cat-oats.webp';

  const catHay = category.toLowerCase();
  if (/home|clean|hygiene/.test(catHay)) return '/images/cat-homecare.webp';
  if (/rice/.test(catHay)) return '/images/cat-rice.webp';
  if (/atta|flour|grain/.test(catHay)) return '/images/cat-atta.webp';
  if (/dal|pulse|lentil/.test(catHay)) return '/images/cat-dal.webp';
  if (/oil/.test(catHay) && !/ghee/.test(catHay)) return '/images/cat-mustard-oil.webp';
  if (/ghee/.test(catHay)) return '/images/cat-ghee.webp';
  if (/dairy|milk/.test(catHay)) return '/images/cat-milk.webp';
  if (/beverage|tea|coffee/.test(catHay)) return '/images/cat-tea-coffee.webp';
  if (/oat|breakfast/.test(catHay)) return '/images/cat-oats.webp';
  return '/images/staples-editorial.webp';
}
