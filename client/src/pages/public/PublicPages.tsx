import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  CheckCircle2,
  Heart,
  Leaf,
  Map as MapIcon,
  MapPin,
  Search,
  ShoppingBasket,
  ShoppingCart,
  Sprout,
  Star,
  Store,
  Truck,
  Handshake,
} from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CHENNAI_DEFAULT_CENTER, formatINR, RADIUS_PRESETS } from '@farm2near/shared';
import { apiClient, ApiClientError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { FarmMap } from '../../components/map/FarmMap';
import { ProductCard, type ProductCardDto } from '../../components/product/ProductCard';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Select,
  Spinner,
  Textarea,
} from '../../components/ui/Primitives';

interface CategoryDto {
  id: string;
  slug: string;
  name: string;
  nameTa: string;
  nameHi: string;
  activeProductCount: number;
}

interface FarmerDto {
  id: string;
  farmName: string;
  farmNameTa: string | null;
  bio: string | null;
  locality: string;
  district: string;
  farmLat: number;
  farmLng: number;
  isOrganicCertified: boolean;
  ratingAvg: number;
  ratingCount: number;
  distanceKm?: number;
  activeProductCount: number;
  offersPickup: boolean;
  offersDelivery: boolean;
  user: { fullName: string };
}

export function HomePage() {
  const navigate = useNavigate();
  const [searchQ, setSearchQ] = useState('');
  const [radiusKm, setRadiusKm] = useState<number>(50);

  const nearbyQuery = useQuery({
    queryKey: ['discovery', 'nearby', radiusKm],
    queryFn: async () =>
      (
        await apiClient.get<{ success: true; data: ProductCardDto[] }>('/discovery/nearby', {
          params: {
            lat: CHENNAI_DEFAULT_CENTER.lat,
            lng: CHENNAI_DEFAULT_CENTER.lng,
            radiusKm,
            limit: 8,
          },
        })
      ).data.data,
  });

  const farmersQuery = useQuery({
    queryKey: ['users', 'farmers', 'featured'],
    queryFn: async () =>
      (await apiClient.get<{ success: true; data: FarmerDto[] }>('/users/farmers/featured?limit=4'))
        .data.data,
  });

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: async () =>
      (await apiClient.get<{ success: true; data: CategoryDto[] }>('/categories')).data.data,
  });

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQ.trim()) params.set('q', searchQ.trim());
    params.set('radiusKm', String(radiusKm));
    navigate(`/marketplace?${params.toString()}`);
  };

  return (
    <PublicLayout>
      <div className="space-y-12">
        {/* Hero */}
        <section className="overflow-hidden rounded-3xl border border-border-soft bg-gradient-to-br from-surface via-cream to-farm-green-light/70 p-6 shadow-sm sm:p-10 lg:p-12">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <Badge tone="green">
                <MapPin className="h-3.5 w-3.5" /> Hyperlocal Farm Marketplace · Chennai & Peri-Urban Belts
              </Badge>
              <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-5xl">
                Fresh From Nearby Farms.{' '}
                <span className="text-farm-green">Directly To You.</span>
              </h1>
              <p className="max-w-2xl text-base text-ink-muted sm:text-lg">
                Connect directly with verified local farmers around Chennai for fresh daily produce
                (B2C) and wholesale bulk supply with RFQ price negotiations (B2B).
              </p>

              <form onSubmit={handleSearch} className="flex flex-col gap-2.5 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                  <Input
                    value={searchQ}
                    onChange={(e) => setSearchQ(e.target.value)}
                    placeholder="Search tomato, தக்காளி, onion, keerai..."
                    className="pl-10 py-2.5"
                  />
                </div>
                <Select
                  value={String(radiusKm)}
                  onChange={(e) => setRadiusKm(Number(e.target.value))}
                  className="sm:w-32 py-2.5"
                >
                  {RADIUS_PRESETS.map((r) => (
                    <option key={r} value={r}>Within {r} km</option>
                  ))}
                </Select>
                <Button type="submit" size="md">
                  Search
                </Button>
              </form>

              <div className="flex flex-wrap gap-3 pt-1">
                <Link to="/register?role=FARMER">
                  <Button variant="primary" size="md">
                    <Sprout className="h-4 w-4" /> Join as Farmer
                  </Button>
                </Link>
                <Link to="/register?role=WHOLESALER">
                  <Button variant="secondary" size="md">
                    <Store className="h-4 w-4" /> Join as Wholesaler
                  </Button>
                </Link>
                <Link to="/marketplace">
                  <Button variant="outline" size="md">
                    <ShoppingBasket className="h-4 w-4" /> Shop Fresh Produce
                  </Button>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="grid grid-cols-2 gap-3">
                {[
                  { icon: <Leaf className="h-6 w-6 text-farm-green" />, title: 'Farm Direct', desc: 'Zero unnecessary middlemen' },
                  { icon: <MapPin className="h-6 w-6 text-accent-deep" />, title: '5–50 km Radius', desc: 'Prioritizes closest farms' },
                  { icon: <Handshake className="h-6 w-6 text-farm-green" />, title: 'Bulk RFQ Quotes', desc: 'Negotiate B2B prices directly' },
                  { icon: <Truck className="h-6 w-6 text-accent-deep" />, title: 'Less Waste', desc: 'Surplus harvest clearance alerts' },
                ].map((stat) => (
                  <Card key={stat.title} className="p-4">
                    {stat.icon}
                    <p className="mt-2 text-sm font-bold text-ink">{stat.title}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">{stat.desc}</p>
                  </Card>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Categories */}
        {categoriesQuery.data && categoriesQuery.data.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-extrabold text-ink">Browse Categories</h2>
              <Link to="/marketplace" className="text-sm font-semibold text-farm-green-dark hover:underline inline-flex items-center gap-1">
                View all <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
              {categoriesQuery.data.map((cat) => (
                <Link
                  key={cat.id}
                  to={`/marketplace?category=${cat.slug}`}
                  className="flex flex-col items-center rounded-2xl border border-border-soft bg-surface p-3 text-center shadow-sm transition-all hover:border-farm-green/40 hover:bg-farm-green-light/40"
                >
                  <Sprout className="h-5 w-5 text-farm-green" />
                  <p className="mt-1.5 text-xs font-bold text-ink">{cat.name}</p>
                  <p className="text-[10px] text-ink-muted">{cat.nameTa}</p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Featured Nearby Produce */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-2xl font-extrabold text-ink">Fresh Produce Near Chennai</h2>
              <p className="text-sm text-ink-muted">Sorted by closest verified farm first.</p>
            </div>
            <Link to="/marketplace">
              <Button variant="outline" size="sm">Open Full Marketplace</Button>
            </Link>
          </div>
          {nearbyQuery.isLoading && <Spinner label="Finding nearby harvests..." />}
          {nearbyQuery.isError && (
            <ErrorState message="Could not load nearby produce right now." onRetry={() => void nearbyQuery.refetch()} />
          )}
          {nearbyQuery.data && nearbyQuery.data.length === 0 && (
            <EmptyState
              title="No produce within selected radius"
              description="Try expanding your distance filter to 50 km."
              action={<Button onClick={() => setRadiusKm(50)}>Expand to 50 km</Button>}
            />
          )}
          {nearbyQuery.data && nearbyQuery.data.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {nearbyQuery.data.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </section>

        {/* How It Works */}
        <section className="rounded-3xl border border-border-soft bg-surface p-6 sm:p-8 shadow-sm">
          <h2 className="text-2xl font-extrabold text-ink text-center">How FARM2NEAR Works</h2>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {[
              { step: '01', title: 'Discover Nearby Farms', desc: 'Share your location or pick a Chennai locality to see farmers within 5, 10, 20, or 50 km.' },
              { step: '02', title: 'Buy Retail or Negotiate Bulk', desc: 'Consumers order fresh kg/gram packs directly; wholesalers send RFQs and compare farm prices.' },
              { step: '03', title: 'Direct Harvest Fulfillment', desc: 'Farmers pack dawn-harvested produce, update live order status, and generate digital invoices.' },
            ].map((s) => (
              <div key={s.step} className="rounded-2xl bg-cream p-5">
                <span className="text-xs font-extrabold text-accent-deep">STEP {s.step}</span>
                <h3 className="mt-1 text-base font-bold text-ink">{s.title}</h3>
                <p className="mt-1.5 text-sm text-ink-muted">{s.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Role Benefits */}
        <section className="grid gap-4 md:grid-cols-3">
          <Card className="border-t-4 border-t-farm-green">
            <h3 className="text-lg font-extrabold text-farm-green-dark">For Farmers</h3>
            <ul className="mt-3 space-y-2 text-sm text-ink-muted">
              <li>• Dual retail (B2C) and wholesale (B2B) pricing</li>
              <li>• Real-time stock & surplus clearance alerts</li>
              <li>• Direct orders, digital invoices & earnings tracker</li>
            </ul>
          </Card>
          <Card className="border-t-4 border-t-accent">
            <h3 className="text-lg font-extrabold text-accent-deep">For Wholesalers</h3>
            <ul className="mt-3 space-y-2 text-sm text-ink-muted">
              <li>• Compare prices across multiple nearby farms</li>
              <li>• Submit RFQs & negotiate bulk rates</li>
              <li>• Track purchase expenditure & invoices</li>
            </ul>
          </Card>
          <Card className="border-t-4 border-t-farm-green-dark">
            <h3 className="text-lg font-extrabold text-ink">For Consumers</h3>
            <ul className="mt-3 space-y-2 text-sm text-ink-muted">
              <li>• Buy dawn-harvested vegetables & fruits locally</li>
              <li>• Search in English, Tamil, or Hindi</li>
              <li>• Transparent farm origin, reviews & COD checkout</li>
            </ul>
          </Card>
        </section>

        {/* Featured Farmers */}
        {farmersQuery.data && farmersQuery.data.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-extrabold text-ink">Featured Verified Farmers</h2>
              <Link to="/farmers" className="text-sm font-semibold text-farm-green-dark hover:underline">
                View directory
              </Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {farmersQuery.data.map((f) => (
                <Card key={f.id}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold text-ink">{f.farmName}</p>
                      <p className="text-xs text-ink-muted">{f.locality}, {f.district}</p>
                    </div>
                    <Badge tone="green">Verified</Badge>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs text-ink-muted">{f.bio}</p>
                  <div className="mt-3 flex items-center justify-between border-t border-border-soft pt-2 text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-accent-deep">
                      <Star className="h-3.5 w-3.5 fill-current" /> {Number(f.ratingAvg).toFixed(1)}
                    </span>
                    <span className="text-ink-muted">{f.activeProductCount} listings</span>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        )}
      </div>
    </PublicLayout>
  );
}

export function MarketplacePage({ mode = 'ALL' }: { mode?: 'ALL' | 'RETAIL' | 'BULK' }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [q, setQ] = useState(searchParams.get('q') ?? '');
  const [category, setCategory] = useState(searchParams.get('category') ?? '');
  const [radiusKm, setRadiusKm] = useState(Number(searchParams.get('radiusKm') ?? 50));
  const [sort, setSort] = useState(searchParams.get('sort') ?? 'distance');
  const [organic, setOrganic] = useState(false);
  const [wasteDeal, setWasteDeal] = useState(false);
  const [showMap, setShowMap] = useState(false);

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: async () =>
      (await apiClient.get<{ success: true; data: CategoryDto[] }>('/categories')).data.data,
  });

  const productsQuery = useQuery({
    queryKey: ['products', { q, category, radiusKm, sort, organic, wasteDeal, mode }],
    queryFn: async () =>
      (
        await apiClient.get<{ success: true; data: ProductCardDto[] }>('/products', {
          params: {
            ...(q.trim() ? { q: q.trim() } : {}),
            ...(category ? { category } : {}),
            ...(mode !== 'ALL' ? { mode } : {}),
            lat: CHENNAI_DEFAULT_CENTER.lat,
            lng: CHENNAI_DEFAULT_CENTER.lng,
            radiusKm,
            sort,
            ...(organic ? { organic: true } : {}),
            ...(wasteDeal ? { wasteDeal: true } : {}),
            limit: 40,
          },
        })
      ).data.data,
  });

  const content = (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">
            {mode === 'BULK' ? 'B2B Bulk Marketplace' : mode === 'RETAIL' ? 'Shop Fresh Produce' : 'Local Marketplace'}
          </h1>
          <p className="text-sm text-ink-muted">
            Verified Chennai-region farmers sorted by distance, price, or stock.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setShowMap((v) => !v)}>
          <MapIcon className="h-4 w-4" />
          {showMap ? 'Hide Map' : 'Show Map'}
        </Button>
      </div>

      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-5">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setSearchParams((prev) => {
                  const next = new URLSearchParams(prev);
                  if (e.target.value) next.set('q', e.target.value);
                  else next.delete('q');
                  return next;
                });
              }}
              placeholder="Search EN / தமிழ் / हिन्दी..."
              className="pl-9"
            />
          </div>
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All Categories</option>
            {categoriesQuery.data?.map((c) => (
              <option key={c.id} value={c.slug}>{c.name} ({c.nameTa})</option>
            ))}
          </Select>
          <Select value={String(radiusKm)} onChange={(e) => setRadiusKm(Number(e.target.value))}>
            {RADIUS_PRESETS.map((r) => (
              <option key={r} value={r}>Within {r} km</option>
            ))}
          </Select>
          <Select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="distance">Nearest first</option>
            <option value="price_asc">Lowest price</option>
            <option value="availability">Highest stock</option>
            <option value="harvest_date">Newest harvest</option>
          </Select>
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-xs font-medium text-ink">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={organic} onChange={(e) => setOrganic(e.target.checked)} className="accent-farm-green" />
            Organic only
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={wasteDeal} onChange={(e) => setWasteDeal(e.target.checked)} className="accent-accent-deep" />
            Surplus / Waste-reduction deals
          </label>
        </div>
      </Card>

      {showMap && productsQuery.data && (
        <FarmMap
          radiusKm={radiusKm}
          markers={productsQuery.data.map((p) => ({
            id: p.id,
            title: `${p.name} — ${p.farmer?.farmName ?? ''}`,
            subtitle: `${formatINR((mode === 'BULK' ? p.wholesalePrice : p.retailPrice) ?? 0)} / ${p.unit}`,
            lat: Number((p as ProductCardDto & { originLat: number }).originLat ?? CHENNAI_DEFAULT_CENTER.lat),
            lng: Number((p as ProductCardDto & { originLng: number }).originLng ?? CHENNAI_DEFAULT_CENTER.lng),
            distanceKm: p.distanceKm,
            href: `/products/${p.id}`,
          }))}
          heightClass="h-96"
        />
      )}

      {productsQuery.isLoading && <Spinner label="Loading fresh produce..." />}
      {productsQuery.isError && (
        <ErrorState message="Failed to load marketplace listings." onRetry={() => void productsQuery.refetch()} />
      )}
      {productsQuery.data && productsQuery.data.length === 0 && (
        <EmptyState
          title="No matching produce found"
          description="Try widening your radius or clearing search filters."
          action={
            <Button
              variant="outline"
              onClick={() => {
                setQ('');
                setCategory('');
                setOrganic(false);
                setWasteDeal(false);
                setRadiusKm(50);
              }}
            >
              Reset filters
            </Button>
          }
        />
      )}
      {productsQuery.data && productsQuery.data.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {productsQuery.data.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              mode={mode === 'BULK' ? 'BULK' : 'RETAIL'}
            />
          ))}
        </div>
      )}
    </div>
  );

  return mode === 'ALL' ? <PublicLayout>{content}</PublicLayout> : content;
}

export function ProductDetailsPage({ embedded = false }: { embedded?: boolean }) {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [qty, setQty] = useState('1');
  const [rfqPrice, setRfqPrice] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const productQuery = useQuery({
    queryKey: ['product', id],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: ProductCardDto & {
            description: string;
            retailMinQty: number;
            retailStepQty: number;
            reviews?: Array<{ id: string; rating: number; comment: string | null; reviewer: { fullName: string }; createdAt: string }>;
            farmer: FarmerDto;
          };
        }>(`/products/${id}`, {
          params: { lat: CHENNAI_DEFAULT_CENTER.lat, lng: CHENNAI_DEFAULT_CENTER.lng },
        })
      ).data.data,
    enabled: Boolean(id),
  });

  const trendsQuery = useQuery({
    queryKey: ['insights', 'price-trends'],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: {
            disclaimer: string;
            indicativeSeries: Array<{ date: string; cropKey: string; avgPrice: number }>;
            confirmedSeries: Array<{ date: string; avgPrice: number; sampleSize: number }>;
          };
        }>('/insights/price-trends')
      ).data.data,
  });

  const addToCartMutation = useMutation({
    mutationFn: async () => {
      await apiClient.post('/cart/items', { productId: id, qty: Number(qty) });
    },
    onSuccess: () => {
      setErrMsg(null);
      setFeedback('Added to cart!');
      void qc.invalidateQueries({ queryKey: ['cart'] });
    },
    onError: (err) => {
      setFeedback(null);
      setErrMsg(err instanceof ApiClientError ? err.message : 'Could not add to cart.');
    },
  });

  const wishlistMutation = useMutation({
    mutationFn: async () => {
      await apiClient.post('/wishlists', { productId: id });
    },
    onSuccess: () => setFeedback('Saved to wishlist.'),
  });

  const rfqMutation = useMutation({
    mutationFn: async () => {
      await apiClient.post('/negotiations', {
        productId: id,
        requestedQty: Number(qty),
        proposedUnitPrice: Number(rfqPrice),
      });
    },
    onSuccess: () => {
      setErrMsg(null);
      setFeedback('RFQ sent to farmer! Track it under Negotiations.');
    },
    onError: (err) => {
      setFeedback(null);
      setErrMsg(err instanceof ApiClientError ? err.message : 'Could not send RFQ.');
    },
  });

  const p = productQuery.data;
  const chartData = (trendsQuery.data?.indicativeSeries ?? [])
    .filter((r) => r.cropKey === 'tomato-local')
    .slice(-14)
    .map((r) => ({
      date: r.date.slice(5),
      indicative: r.avgPrice,
      confirmed: trendsQuery.data?.confirmedSeries.find((c) => c.date === r.date)?.avgPrice ?? null,
    }));

  const body = (
    <div className="space-y-6">
      {productQuery.isLoading && <Spinner label="Loading product details..." />}
      {productQuery.isError && <ErrorState message="Product not found or unavailable." />}
      {p && (
        <>
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="flex flex-col items-center justify-center bg-gradient-to-br from-farm-green-light via-cream to-accent-soft/40 p-10 lg:col-span-5">
              {p.images?.[0]?.url ? (
                <img src={p.images[0].url} alt={p.name} className="max-h-72 rounded-2xl object-cover shadow" />
              ) : (
                <Sprout className="h-24 w-24 text-farm-green/60" />
              )}
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {p.isOrganic && <Badge tone="green">Organic</Badge>}
                <Badge tone="neutral">{p.qualityGrade}</Badge>
                {p.distanceKm !== null && <Badge tone="amber">{p.distanceKm} km away</Badge>}
              </div>
            </Card>

            <Card className="space-y-4 lg:col-span-7">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-farm-green">
                  {p.category?.name}
                </p>
                <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">{p.name}</h1>
                {p.nameTa && <p className="text-base text-ink-muted">{p.nameTa} {p.nameHi ? `· ${p.nameHi}` : ''}</p>}
              </div>

              <p className="text-sm text-ink-muted">{p.description}</p>

              <div className="grid gap-3 rounded-2xl bg-cream p-4 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-ink-muted">Retail Price (B2C)</p>
                  <p className="text-xl font-extrabold text-farm-green-dark">
                    {p.retailPrice ? formatINR(p.retailPrice) : '—'} <span className="text-xs font-medium">/ {p.unit}</span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-ink-muted">Wholesale (B2B)</p>
                  <p className="text-xl font-extrabold text-accent-deep">
                    {p.wholesalePrice ? formatINR(p.wholesalePrice) : '—'} <span className="text-xs font-medium">/ {p.unit}</span>
                  </p>
                  <p className="text-[11px] text-ink-muted">MOQ: {p.minOrderQty} {p.unit}</p>
                </div>
                <div>
                  <p className="text-xs text-ink-muted">Available Stock</p>
                  <p className="text-xl font-extrabold text-ink">
                    {p.inventory?.availableQty ?? 0} <span className="text-xs font-medium">{p.unit}</span>
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-border-soft p-3 text-sm">
                <p className="font-bold text-ink">{p.farmer.farmName}</p>
                <p className="text-xs text-ink-muted">
                  {p.farmer.locality}, {p.farmer.district} · Rating {Number(p.farmer.ratingAvg).toFixed(1)} ★
                </p>
              </div>

              {feedback && (
                <div className="flex items-center gap-2 rounded-xl bg-farm-green-light px-3 py-2 text-sm text-farm-green-dark">
                  <CheckCircle2 className="h-4 w-4" /> {feedback}
                </div>
              )}
              {errMsg && (
                <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{errMsg}</div>
              )}

              <div className="flex flex-wrap items-end gap-3 pt-1">
                <div className="w-28">
                  <Field label={`Qty (${p.unit})`}>
                    <Input
                      type="number"
                      min={0.25}
                      step={0.25}
                      value={qty}
                      onChange={(e) => setQty(e.target.value)}
                    />
                  </Field>
                </div>
                <Button
                  onClick={() => {
                    if (!user) navigate(`/login?next=/products/${p.id}`);
                    else addToCartMutation.mutate();
                  }}
                  isLoading={addToCartMutation.isPending}
                >
                  <ShoppingCart className="h-4 w-4" /> Add to Cart
                </Button>
                {user && (
                  <Button
                    variant="outline"
                    onClick={() => wishlistMutation.mutate()}
                    isLoading={wishlistMutation.isPending}
                  >
                    <Heart className="h-4 w-4" /> Save
                  </Button>
                )}
              </div>

              {user?.role === 'WHOLESALER' && (
                <div className="flex flex-wrap items-end gap-3 border-t border-border-soft pt-4">
                  <div className="w-40">
                    <Field label={`Offer Price (₹/${p.unit})`}>
                      <Input
                        type="number"
                        min={1}
                        step={0.5}
                        placeholder={String(p.wholesalePrice ?? p.retailPrice ?? 25)}
                        value={rfqPrice}
                        onChange={(e) => setRfqPrice(e.target.value)}
                      />
                    </Field>
                  </div>
                  <Button
                    variant="secondary"
                    disabled={!rfqPrice}
                    onClick={() => rfqMutation.mutate()}
                    isLoading={rfqMutation.isPending}
                  >
                    <Handshake className="h-4 w-4" /> Send Bulk RFQ
                  </Button>
                </div>
              )}
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <h2 className="text-lg font-bold text-ink">Market Price Trend</h2>
              <p className="text-xs text-ink-muted mb-3">
                {trendsQuery.data?.disclaimer}
              </p>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="indicative"
                      name="Indicative Market (Ref)"
                      stroke="#E76F51"
                      strokeDasharray="5 5"
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="confirmed"
                      name="Confirmed Orders"
                      stroke="#2E7D32"
                      strokeWidth={2}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card>
              <h2 className="text-lg font-bold text-ink">Verified Buyer Reviews</h2>
              <div className="mt-3 space-y-3">
                {!p.reviews || p.reviews.length === 0 ? (
                  <p className="text-sm text-ink-muted">No reviews yet. Be the first after your order is delivered!</p>
                ) : (
                  p.reviews.map((rev) => (
                    <div key={rev.id} className="rounded-xl bg-cream p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-ink">{rev.reviewer.fullName}</span>
                        <span className="font-semibold text-accent-deep">{rev.rating} ★</span>
                      </div>
                      {rev.comment && <p className="mt-1 text-sm text-ink-muted">{rev.comment}</p>}
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );

  return embedded ? body : <PublicLayout>{body}</PublicLayout>;
}

export function FarmerDirectoryPage({ embedded = false }: { embedded?: boolean }) {
  const [radiusKm, setRadiusKm] = useState(50);
  const farmersQuery = useQuery({
    queryKey: ['discovery', 'farmers', radiusKm],
    queryFn: async () =>
      (
        await apiClient.get<{ success: true; data: FarmerDto[] }>('/discovery/farmers', {
          params: {
            lat: CHENNAI_DEFAULT_CENTER.lat,
            lng: CHENNAI_DEFAULT_CENTER.lng,
            radiusKm,
          },
        })
      ).data.data,
  });

  const content = (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">Verified Farmer Directory</h1>
          <p className="text-sm text-ink-muted">Explore local growers around Chennai on the interactive map.</p>
        </div>
        <Select value={String(radiusKm)} onChange={(e) => setRadiusKm(Number(e.target.value))} className="w-40">
          {RADIUS_PRESETS.map((r) => (
            <option key={r} value={r}>Within {r} km</option>
          ))}
        </Select>
      </div>

      {farmersQuery.data && (
        <FarmMap
          radiusKm={radiusKm}
          markers={farmersQuery.data.map((f) => ({
            id: f.id,
            title: f.farmName,
            subtitle: `${f.locality} · ${f.activeProductCount} listings`,
            lat: f.farmLat,
            lng: f.farmLng,
            distanceKm: f.distanceKm,
            href: `/marketplace?q=${encodeURIComponent(f.locality)}`,
          }))}
        />
      )}

      {farmersQuery.isLoading && <Spinner label="Finding verified farmers..." />}
      {farmersQuery.isError && <ErrorState message="Could not load farmers." />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {farmersQuery.data?.map((f) => (
          <Card key={f.id}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-bold text-ink">{f.farmName}</h2>
                {f.farmNameTa && <p className="text-xs text-ink-muted">{f.farmNameTa}</p>}
              </div>
              <Badge tone="green">Verified</Badge>
            </div>
            <p className="mt-2 text-xs text-ink-muted">{f.bio}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <Badge tone="amber">{f.distanceKm ?? 0} km</Badge>
              {f.isOrganicCertified && <Badge tone="green">Organic</Badge>}
              <Badge tone="neutral">{f.activeProductCount} products</Badge>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-border-soft pt-2.5 text-xs">
              <span className="font-semibold text-accent-deep">{Number(f.ratingAvg).toFixed(1)} ★ ({f.ratingCount})</span>
              <Link to={`/marketplace?q=${encodeURIComponent(f.locality)}`} className="font-semibold text-farm-green-dark hover:underline">
                View Produce →
              </Link>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );

  return embedded ? content : <PublicLayout>{content}</PublicLayout>;
}

export function AboutPage() {
  return (
    <PublicLayout>
      <Card className="mx-auto max-w-3xl space-y-4 p-8">
        <Badge tone="green">About FARM2NEAR</Badge>
        <h1 className="text-3xl font-extrabold text-ink">Building shorter, fairer farm-to-buyer supply chains.</h1>
        <p className="text-sm leading-relaxed text-ink-muted">
          FARM2NEAR connects local farmers around Chennai directly with wholesalers, vegetable shops,
          and households. By matching supply with nearby demand inside a 5–50 km radius, we help
          reduce transport costs, cut post-harvest food waste, and give transparent pricing to both
          growers and buyers.
        </p>
        <div className="grid gap-4 pt-2 sm:grid-cols-2">
          <div className="rounded-2xl bg-cream p-4">
            <h2 className="font-bold text-farm-green-dark">Direct B2B Wholesale</h2>
            <p className="mt-1 text-xs text-ink-muted">MOQ bulk listings, multi-farm price comparison, RFQ negotiations, and digital invoices.</p>
          </div>
          <div className="rounded-2xl bg-cream p-4">
            <h2 className="font-bold text-accent-deep">Fresh B2C Retail</h2>
            <p className="mt-1 text-xs text-ink-muted">Dawn-harvested produce, surplus clearance deals, Tamil/Hindi/English discovery, and order tracking.</p>
          </div>
        </div>
      </Card>
    </PublicLayout>
  );
}

export function HowItWorksPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-4xl space-y-6">
        <h1 className="text-3xl font-extrabold text-ink text-center">How FARM2NEAR Works</h1>
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <Sprout className="h-7 w-7 text-farm-green" />
            <h2 className="mt-3 text-lg font-bold">1. Farmers</h2>
            <p className="mt-1 text-sm text-ink-muted">Register, submit verification documents, list produce in EN/TA/HI with B2C & B2B prices, manage stock, fulfill orders, and track earnings.</p>
          </Card>
          <Card>
            <Store className="h-7 w-7 text-accent-deep" />
            <h2 className="mt-3 text-lg font-bold">2. Wholesalers</h2>
            <p className="mt-1 text-sm text-ink-muted">Discover verified farms within 5–50 km, compare wholesale prices, send RFQs to negotiate rates, convert accepted quotes to orders, and download invoices.</p>
          </Card>
          <Card>
            <ShoppingBasket className="h-7 w-7 text-farm-green-dark" />
            <h2 className="mt-3 text-lg font-bold">3. Consumers</h2>
            <p className="mt-1 text-sm text-ink-muted">Search fresh produce near your Chennai locality, add to cart, checkout via COD (or Razorpay when configured), track delivery, and rate farmers.</p>
          </Card>
        </div>
      </div>
    </PublicLayout>
  );
}

export function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sentId, setSentId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const submitMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post<{ success: true; data: { id: string } }>('/contact', {
          name,
          email,
          phone: phone || undefined,
          subject,
          message,
        })
      ).data.data,
    onSuccess: (d) => {
      setErr(null);
      setSentId(d.id);
      setName('');
      setEmail('');
      setPhone('');
      setSubject('');
      setMessage('');
    },
    onError: (e) => setErr(e instanceof ApiClientError ? e.message : 'Failed to send message.'),
  });

  return (
    <PublicLayout>
      <Card className="mx-auto max-w-xl p-6 sm:p-8">
        <h1 className="text-2xl font-extrabold text-ink">Contact Us</h1>
        <p className="mt-1 text-sm text-ink-muted">Questions about onboarding, bulk sourcing, or support? Reach our Chennai team.</p>

        {sentId && (
          <div className="mt-4 rounded-xl bg-farm-green-light px-4 py-3 text-sm text-farm-green-dark">
            Thank you! Your message was saved (Ref: <code>{sentId.slice(0, 8)}</code>).
          </div>
        )}
        {err && <div className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{err}</div>}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitMutation.mutate();
          }}
          className="mt-5 space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name"><Input required value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <Field label="Email"><Input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Phone (optional)"><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
            <Field label="Subject"><Input required value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
          </div>
          <Field label="Message">
            <Textarea required rows={4} minLength={10} value={message} onChange={(e) => setMessage(e.target.value)} />
          </Field>
          <Button type="submit" isLoading={submitMutation.isPending}>Send Message</Button>
        </form>
      </Card>
    </PublicLayout>
  );
}
