import { Leaf, MapPin, Sprout, Star, AlertTriangle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatINR } from '@farm2near/shared';
import { Badge } from '../ui/Primitives';

export interface ProductCardDto {
  id: string;
  name: string;
  nameTa?: string | null;
  nameHi?: string | null;
  unit: string;
  retailPrice: number | null;
  wholesalePrice: number | null;
  minOrderQty: number;
  qualityGrade: string;
  isOrganic: boolean;
  harvestDate?: string | null;
  distanceKm?: number | null;
  images?: Array<{ url: string; altText?: string | null }>;
  inventory?: { availableQty: number } | null;
  farmer?: {
    id: string;
    farmName: string;
    locality: string;
    ratingAvg?: number;
  };
  category?: { name: string; nameTa?: string; slug: string };
  excessProduceAlerts?: Array<{ discountedPrice: number; reason: string }>;
}

export function ProductCard({
  product,
  mode = 'RETAIL',
  detailBasePath = '/products',
}: {
  product: ProductCardDto;
  mode?: 'RETAIL' | 'BULK';
  detailBasePath?: string;
}) {
  const price = mode === 'BULK' ? (product.wholesalePrice ?? product.retailPrice) : (product.retailPrice ?? product.wholesalePrice);
  const wasteAlert = product.excessProduceAlerts?.[0];
  const imgUrl = product.images?.[0]?.url;
  const available = product.inventory?.availableQty ?? 0;

  return (
    <Link
      to={`${detailBasePath}/${product.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-border-soft bg-surface shadow-sm transition-all hover:-translate-y-0.5 hover:border-farm-green/40 hover:shadow-md"
    >
      <div className="relative h-40 overflow-hidden bg-gradient-to-br from-farm-green-light via-cream to-accent-soft/50">
        {imgUrl ? (
          <img src={imgUrl} alt={product.name} className="h-full w-full object-cover transition-transform group-hover:scale-105" />
        ) : (
          <div className="flex h-full items-center justify-center text-farm-green/40">
            <Sprout className="h-14 w-14" aria-hidden="true" />
          </div>
        )}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {product.isOrganic && (
            <Badge tone="green">
              <Leaf className="h-3 w-3" /> Organic
            </Badge>
          )}
          {wasteAlert && (
            <Badge tone="amber">
              <AlertTriangle className="h-3 w-3" /> Surplus Deal
            </Badge>
          )}
        </div>
        {product.distanceKm !== null && product.distanceKm !== undefined && (
          <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-surface/95 px-2.5 py-0.5 text-[11px] font-bold text-ink shadow-sm">
            <MapPin className="h-3 w-3 text-accent-deep" />
            {product.distanceKm} km
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold text-ink group-hover:text-farm-green-dark">
              {product.name}
            </h3>
            {product.nameTa && (
              <p className="truncate text-xs text-ink-muted">{product.nameTa}</p>
            )}
          </div>
          {product.category && (
            <span className="shrink-0 rounded-lg bg-cream px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
              {product.category.name}
            </span>
          )}
        </div>

        {product.farmer && (
          <div className="mt-2 flex items-center justify-between text-xs text-ink-muted">
            <span className="truncate">{product.farmer.farmName} · {product.farmer.locality}</span>
            {product.farmer.ratingAvg ? (
              <span className="ml-1 inline-flex shrink-0 items-center gap-0.5 font-semibold text-accent-deep">
                <Star className="h-3 w-3 fill-current" />
                {Number(product.farmer.ratingAvg).toFixed(1)}
              </span>
            ) : null}
          </div>
        )}

        <div className="mt-auto pt-3 flex items-end justify-between border-t border-border-soft/70">
          <div>
            {wasteAlert ? (
              <div className="flex items-baseline gap-1.5">
                <span className="text-lg font-extrabold text-accent-deep">
                  {formatINR(wasteAlert.discountedPrice)}
                </span>
                {price && <span className="text-xs text-ink-muted line-through">{formatINR(price)}</span>}
              </div>
            ) : (
              <p className="text-lg font-extrabold text-farm-green-dark">
                {price ? formatINR(price) : '—'}
                <span className="ml-1 text-xs font-medium text-ink-muted">/ {product.unit}</span>
              </p>
            )}
            {mode === 'BULK' && (
              <p className="text-[11px] font-medium text-ink-muted">MOQ: {product.minOrderQty} {product.unit}</p>
            )}
          </div>
          <span className="text-[11px] font-semibold text-ink-muted">
            {available > 0 ? `${available} ${product.unit} left` : 'Out of stock'}
          </span>
        </div>
      </div>
    </Link>
  );
}
