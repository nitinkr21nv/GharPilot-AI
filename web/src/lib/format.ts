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
  if (/ghee|oil|mustard|sunflower|groundnut/.test(itemHay)) return '/images/cat-ghee.webp';
  if (/rice|basmati|sona|masoori|poha/.test(itemHay)) return '/images/cat-rice.webp';
  if (/atta|flour|wheat|maida|besan/.test(itemHay)) return '/images/cat-atta.webp';
  if (/dal|pulse|lentil|toor|moong|chana/.test(itemHay)) return '/images/cat-dal.webp';
  if (/dish|detergent|clean|soap|gel|wash/.test(itemHay)) return '/images/cat-homecare.webp';
  if (/oat|cereal|muesli|coffee|tea|chai/.test(itemHay)) return '/images/cat-oats.webp';
  if (/milk|dahi|curd|paneer|toned|butter/.test(itemHay)) return '/images/cat-milk.webp';

  const catHay = category.toLowerCase();
  if (/home|clean|hygiene/.test(catHay)) return '/images/cat-homecare.webp';
  if (/rice/.test(catHay)) return '/images/cat-rice.webp';
  if (/atta|flour|grain/.test(catHay)) return '/images/cat-atta.webp';
  if (/dal|pulse|lentil/.test(catHay)) return '/images/cat-dal.webp';
  if (/ghee|oil/.test(catHay)) return '/images/cat-ghee.webp';
  if (/dairy|milk/.test(catHay)) return '/images/cat-milk.webp';
  if (/oat|breakfast|beverage/.test(catHay)) return '/images/cat-oats.webp';
  return '/images/staples-editorial.webp';
}
