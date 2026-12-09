import React from 'react';
import { resolveCategoryPhoto } from '@/lib/format';

interface ProductThumbProps {
  name: string;
  category?: string;
  sku?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function resolveProductArtwork(name: string, category = '', sku = ''): string {
  return resolveCategoryPhoto(name, category, sku);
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
      className={`shrink-0 border border-[var(--color-border)] bg-[#FAF8F3] object-cover transition-transform duration-300 ${SIZE_CLASSES[size]} ${className}`}
    />
  );
}
