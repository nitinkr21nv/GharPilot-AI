import React from 'react';

interface ProductThumbProps {
  name: string;
  category?: string;
  sku?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function resolveProductArtwork(name: string, category = '', sku = ''): string {
  const hay = `${name} ${category} ${sku}`.toLowerCase();
  if (/milk|dairy|curd|paneer|toned/.test(hay)) return '/products/milk.svg';
  if (/atta|flour|wheat|rice|basmati/.test(hay)) return '/products/atta.svg';
  if (/dal|pulse|lentil|toor|moong|chana/.test(hay)) return '/products/dal.svg';
  if (/ghee|butter/.test(hay)) return '/products/ghee.svg';
  if (/oil|mustard|sunflower|groundnut/.test(hay)) return '/products/oil.svg';
  if (/oat|breakfast|cereal|poha|muesli/.test(hay)) return '/products/oats.svg';
  if (/coffee|tea|chai|beverage/.test(hay)) return '/products/coffee.svg';
  if (/dish|detergent|clean|soap|home|hygiene/.test(hay)) return '/products/dishwash.svg';
  return '/products/default-pantry.svg';
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-10 w-10 rounded-lg',
  md: 'h-12 w-12 rounded-xl',
  lg: 'h-16 w-16 rounded-2xl',
};

export function ProductThumb({
  name,
  category,
  sku,
  size = 'md',
  className = '',
}: ProductThumbProps) {
  const src = resolveProductArtwork(name, category, sku);
  return (
    <img
      src={src}
      alt={name}
      width={size === 'lg' ? 64 : size === 'md' ? 48 : 40}
      height={size === 'lg' ? 64 : size === 'md' ? 48 : 40}
      decoding="async"
      className={`shrink-0 border border-[var(--color-border)] bg-[#FAF8F3] object-cover ${SIZE_CLASSES[size]} ${className}`}
    />
  );
}
