import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Handshake, Heart, ShoppingCart, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { formatINR, ORDER_STATUS_LABELS, type OrderStatus } from '@farm2near/shared';
import { apiClient, ApiClientError, downloadAuthenticatedFile } from '../../api/client';
import { fetchCapabilities } from '../../api/health';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { ProductCard, type ProductCardDto } from '../../components/product/ProductCard';
import { FarmerDirectoryPage, MarketplacePage, ProductDetailsPage } from '../public/PublicPages';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Select, Spinner } from '../../components/ui/Primitives';

export function ConsumerDashboardPage() {
  const recQuery = useQuery({
    queryKey: ['insights', 'recommendations'],
    queryFn: async () =>
      (await apiClient.get<{ success: true; data: ProductCardDto[] }>('/insights/recommendations')).data.data,
  });

  return (
    <DashboardLayout title="Fresh Produce Near You">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-muted">Recommended picks from verified Chennai-area farmers.</p>
          <Link to="/consumer/shop"><Button size="sm">Shop All Produce</Button></Link>
        </div>
        {recQuery.isLoading && <Spinner />}
        {recQuery.isError && (
          <ErrorState
            message="Could not load recommendations right now."
            onRetry={() => void recQuery.refetch()}
          />
        )}
        {recQuery.data?.length === 0 && (
          <EmptyState
            title="No active produce listings yet"
            description="Recommendations will appear here after verified farmers publish available produce."
            action={<Link to="/consumer/shop"><Button variant="outline">Browse the marketplace</Button></Link>}
          />
        )}
        {recQuery.data && recQuery.data.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recQuery.data.map((p) => (
              <ProductCard key={p.id} product={p} detailBasePath="/consumer/products" />
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

export function ConsumerShopPage() {
  return (
    <DashboardLayout title="Shop Fresh Produce">
      <MarketplacePage mode="RETAIL" />
    </DashboardLayout>
  );
}

export function ConsumerProductDetailsPage() {
  return (
    <DashboardLayout title="Product Details">
      <ProductDetailsPage embedded />
    </DashboardLayout>
  );
}

export function CartPage() {
  const qc = useQueryClient();
  const cartQuery = useQuery({
    queryKey: ['cart'],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: {
            subtotal: number;
            items: Array<{
              id: string;
              productId: string;
              qty: number;
              unitPrice: number;
              lineSubtotal: number;
              stockWarning: boolean;
              product: { id: string; name: string; unit: string; farmer: { farmName: string } };
            }>;
          };
        }>('/cart')
      ).data.data,
  });

  const removeMut = useMutation({
    mutationFn: async (itemId: string) => apiClient.delete(`/cart/items/${itemId}`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['cart'] }),
  });

  return (
    <DashboardLayout title="My Cart">
      {cartQuery.isLoading && <Spinner />}
      {cartQuery.data && cartQuery.data.items.length === 0 && (
        <EmptyState
          icon={<ShoppingCart className="h-8 w-8" />}
          title="Your cart is empty"
          description="Browse fresh vegetables, fruits, and greens from nearby farmers."
          action={<Link to="/consumer/shop"><Button>Shop Fresh Produce</Button></Link>}
        />
      )}
      {cartQuery.data && cartQuery.data.items.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            {cartQuery.data.items.map((item) => (
              <Card key={item.id} className="flex items-center justify-between gap-4">
                <div>
                  <p className="font-bold text-ink">{item.product.name}</p>
                  <p className="text-xs text-ink-muted">{item.product.farmer.farmName} · {item.qty} {item.product.unit} × {formatINR(item.unitPrice)}</p>
                  {item.stockWarning && <Badge tone="amber" className="mt-1">Check available stock</Badge>}
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-extrabold text-farm-green-dark">{formatINR(item.lineSubtotal)}</span>
                  <button
                    type="button"
                    onClick={() => removeMut.mutate(item.id)}
                    className="rounded-lg p-1.5 text-ink-muted hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    aria-label="Remove item"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </Card>
            ))}
          </div>
          <Card className="h-fit space-y-4">
            <h2 className="text-lg font-bold">Order Summary</h2>
            <div className="flex justify-between text-sm">
              <span className="text-ink-muted">Subtotal</span>
              <span className="font-bold">{formatINR(cartQuery.data.subtotal)}</span>
            </div>
            <Link to="/consumer/checkout" className="block">
              <Button className="w-full" size="lg">Proceed to Checkout</Button>
            </Link>
          </Card>
        </div>
      )}
    </DashboardLayout>
  );
}

export function CheckoutPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [addressId, setAddressId] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState('LOCAL_DELIVERY');
  const [paymentMethod, setPaymentMethod] = useState<'COD' | 'RAZORPAY'>('COD');
  const [err, setErr] = useState<string | null>(null);

  const capsQuery = useQuery({ queryKey: ['system', 'capabilities'], queryFn: fetchCapabilities });
  const addrQuery = useQuery({
    queryKey: ['addresses'],
    queryFn: async () =>
      (await apiClient.get<{ success: true; data: Array<{ id: string; label: string; line1: string; locality: string; isDefault: boolean }> }>('/addresses')).data.data,
  });

  const checkoutMut = useMutation({
    mutationFn: async () => {
      const selected = addressId || addrQuery.data?.find((a) => a.isDefault)?.id || addrQuery.data?.[0]?.id;
      if (!selected) throw new Error('Please add a delivery address in your Profile first.');
      const key = `chk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      return apiClient.post(
        '/orders',
        { deliveryAddressId: selected, paymentMethod, deliveryMethod, fromCart: true },
        { headers: { 'Idempotency-Key': key } },
      );
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['cart'] });
      void qc.invalidateQueries({ queryKey: ['orders'] });
      navigate('/consumer/orders');
    },
    onError: (e) => setErr(e instanceof ApiClientError ? e.message : (e as Error).message),
  });

  const razorpayReady = capsQuery.data?.razorpayConfigured ?? false;

  return (
    <DashboardLayout title="Checkout">
      <Card className="mx-auto max-w-xl space-y-5 p-6">
        {err && <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{err}</div>}
        {addrQuery.data?.length === 0 ? (
          <EmptyState
            title="Delivery address required"
            description="Save a Chennai address in your Profile before placing an order."
            action={<Link to="/consumer/profile"><Button>Add Address</Button></Link>}
          />
        ) : (
          <>
            <Field label="Delivery Address">
              <Select value={addressId || addrQuery.data?.[0]?.id || ''} onChange={(e) => setAddressId(e.target.value)}>
                {addrQuery.data?.map((a) => (
                  <option key={a.id} value={a.id}>{a.label} — {a.line1}, {a.locality}</option>
                ))}
              </Select>
            </Field>
            <Field label="Fulfillment Method">
              <Select value={deliveryMethod} onChange={(e) => setDeliveryMethod(e.target.value)}>
                <option value="LOCAL_DELIVERY">Local Delivery</option>
                <option value="FARM_PICKUP">Farm Pickup (₹0 fee)</option>
              </Select>
            </Field>
            <Field label="Payment Method">
              <div className="space-y-2">
                <label className="flex items-center gap-2 rounded-xl border border-border-soft p-3 text-sm cursor-pointer">
                  <input type="radio" checked={paymentMethod === 'COD'} onChange={() => setPaymentMethod('COD')} />
                  <span className="font-semibold">Cash on Delivery (COD)</span>
                </label>
                <label className="flex items-center gap-2 rounded-xl border border-border-soft p-3 text-sm opacity-80">
                  <input
                    type="radio"
                    disabled={!razorpayReady}
                    checked={paymentMethod === 'RAZORPAY'}
                    onChange={() => setPaymentMethod('RAZORPAY')}
                  />
                  <div>
                    <span className="font-semibold">Razorpay Online Payment</span>
                    {!razorpayReady && (
                      <p className="text-xs text-accent-deep">
                        Not configured in this environment — set RAZORPAY_* keys to enable Test Mode.
                      </p>
                    )}
                  </div>
                </label>
              </div>
            </Field>
            <Button className="w-full" size="lg" onClick={() => checkoutMut.mutate()} isLoading={checkoutMut.isPending}>
              Place Order
            </Button>
          </>
        )}
      </Card>
    </DashboardLayout>
  );
}

export function BuyerOrdersPage({ title = 'My Orders' }: { title?: string }) {
  const qc = useQueryClient();
  const [reviewOrderId, setReviewOrderId] = useState<string | null>(null);
  const [rating, setRating] = useState('5');
  const [comment, setComment] = useState('');

  const ordersQuery = useQuery({
    queryKey: ['orders', 'buyer'],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: Array<{
            id: string;
            orderNumber: string;
            status: OrderStatus;
            totalAmount: number;
            paymentMethod: string;
            farmer: { farmName: string; locality: string };
            items: Array<{ productId: string; productNameSnapshot: string; orderedQty: number; unitSnapshot: string }>;
          }>;
        }>('/orders?role=buyer')
      ).data.data,
  });

  const statusMut = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: OrderStatus }) =>
      apiClient.patch(`/orders/${id}/status`, { status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['orders', 'buyer'] }),
  });

  const reviewMut = useMutation({
    mutationFn: async ({ orderId, productId }: { orderId: string; productId?: string }) =>
      apiClient.post('/reviews', { orderId, productId, rating: Number(rating), comment }),
    onSuccess: () => {
      setReviewOrderId(null);
      setComment('');
    },
  });

  return (
    <DashboardLayout title={title}>
      {ordersQuery.isLoading && <Spinner />}
      {ordersQuery.data?.length === 0 && (
        <EmptyState title="No orders placed yet" description="Place your first fresh produce order today." />
      )}
      <div className="space-y-4">
        {ordersQuery.data?.map((o) => (
          <Card key={o.id} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-bold">{o.orderNumber}</p>
                <p className="text-xs text-ink-muted">{o.farmer.farmName} ({o.farmer.locality}) · {o.paymentMethod}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={o.status === 'COMPLETED' ? 'green' : o.status === 'CANCELLED' ? 'red' : 'amber'}>
                  {ORDER_STATUS_LABELS[o.status]}
                </Badge>
                <span className="font-extrabold text-farm-green-dark">{formatINR(o.totalAmount)}</span>
              </div>
            </div>
            <p className="text-xs text-ink-muted">
              {o.items.map((i) => `${i.productNameSnapshot} (${i.orderedQty} ${i.unitSnapshot})`).join(', ')}
            </p>
            <div className="flex flex-wrap gap-2">
              {o.status === 'DELIVERED' && (
                <Button size="sm" onClick={() => statusMut.mutate({ id: o.id, status: 'COMPLETED' })}>
                  Confirm Received
                </Button>
              )}
              {(o.status === 'ORDER_PLACED' || o.status === 'ACCEPTED') && (
                <Button size="sm" variant="outline" onClick={() => statusMut.mutate({ id: o.id, status: 'CANCELLED' })}>
                  Cancel Order
                </Button>
              )}
              {(o.status === 'DELIVERED' || o.status === 'COMPLETED') && (
                <Button size="sm" variant="secondary" onClick={() => setReviewOrderId(o.id)}>
                  Write Review
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => void downloadAuthenticatedFile(`/orders/${o.id}/invoice`, `${o.orderNumber}-invoice.pdf`)}
              >
                <Download className="h-3.5 w-3.5" /> Invoice PDF
              </Button>
            </div>
            {reviewOrderId === o.id && (
              <div className="mt-3 space-y-2 rounded-xl bg-cream p-3">
                <div className="flex gap-2">
                  <Select value={rating} onChange={(e) => setRating(e.target.value)} className="w-28">
                    {[5, 4, 3, 2, 1].map((r) => <option key={r} value={r}>{r} ★</option>)}
                  </Select>
                  <Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Share freshness feedback..." />
                </div>
                <Button
                  size="sm"
                  onClick={() => reviewMut.mutate({ orderId: o.id, productId: o.items[0]?.productId })}
                  isLoading={reviewMut.isPending}
                >
                  Submit Review
                </Button>
              </div>
            )}
          </Card>
        ))}
      </div>
    </DashboardLayout>
  );
}

export function WishlistPage() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['wishlists'],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: Array<{ id: string; productId: string; product: { name: string; retailPrice: number | null; unit: string; farmer: { farmName: string } } }>;
        }>('/wishlists')
      ).data.data,
  });

  const delMut = useMutation({
    mutationFn: async (productId: string) => apiClient.delete(`/wishlists/${productId}`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['wishlists'] }),
  });

  return (
    <DashboardLayout title="Saved Wishlist">
      {query.isLoading && <Spinner />}
      {query.data?.length === 0 && (
        <EmptyState icon={<Heart className="h-8 w-8" />} title="No saved items" description="Save your favorite farm produce for quick reordering." />
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {query.data?.map((w) => (
          <Card key={w.id} className="flex items-center justify-between gap-3">
            <div>
              <Link to={`/consumer/products/${w.productId}`} className="font-bold hover:text-farm-green-dark">{w.product.name}</Link>
              <p className="text-xs text-ink-muted">{w.product.farmer.farmName} · {w.product.retailPrice ? formatINR(w.product.retailPrice) : '—'} / {w.product.unit}</p>
            </div>
            <button type="button" onClick={() => delMut.mutate(w.productId)} className="rounded-lg p-1.5 text-ink-muted hover:bg-red-50 hover:text-red-600 cursor-pointer">
              <Trash2 className="h-4 w-4" />
            </button>
          </Card>
        ))}
      </div>
    </DashboardLayout>
  );
}

// =============================================================================
// Wholesaler Pages
// =============================================================================

export function WholesalerDashboardPage() {
  const kpiQuery = useQuery({
    queryKey: ['insights', 'wholesaler', 'kpis'],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: {
            nearbyFarmers: number;
            bulkProduceCount: number;
            activeOrders: number;
            pendingNegotiations: number;
            totalExpenditure: number;
          };
        }>('/insights/wholesaler/kpis')
      ).data.data,
  });
  const d = kpiQuery.data;

  return (
    <DashboardLayout title="Wholesaler Dashboard">
      {kpiQuery.isLoading && <Spinner />}
      {kpiQuery.isError && <ErrorState message="Could not load dashboard metrics." />}
      {d && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Card><p className="text-xs text-ink-muted">Nearby Farmers</p><p className="mt-1 text-2xl font-extrabold">{d.nearbyFarmers}</p></Card>
            <Card><p className="text-xs text-ink-muted">Bulk Listings</p><p className="mt-1 text-2xl font-extrabold">{d.bulkProduceCount}</p></Card>
            <Card><p className="text-xs text-ink-muted">Active Orders</p><p className="mt-1 text-2xl font-extrabold text-accent-deep">{d.activeOrders}</p></Card>
            <Card><p className="text-xs text-ink-muted">Pending RFQs</p><p className="mt-1 text-2xl font-extrabold">{d.pendingNegotiations}</p></Card>
            <Card><p className="text-xs text-ink-muted">Total Spend</p><p className="mt-1 text-2xl font-extrabold text-farm-green-dark">{formatINR(d.totalExpenditure)}</p></Card>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/wholesaler/marketplace"><Button>Browse Bulk Produce</Button></Link>
            <Link to="/wholesaler/compare"><Button variant="outline">Compare Prices</Button></Link>
            <Link to="/wholesaler/negotiations"><Button variant="secondary">Open Negotiations</Button></Link>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

export function WholesalerFarmersPage() {
  return (
    <DashboardLayout title="Discover Nearby Farmers">
      <FarmerDirectoryPage embedded />
    </DashboardLayout>
  );
}

export function WholesalerBulkMarketplacePage() {
  return (
    <DashboardLayout title="Bulk Marketplace (B2B)">
      <MarketplacePage mode="BULK" />
    </DashboardLayout>
  );
}

export function WholesalerComparePage() {
  const [q, setQ] = useState('');
  const compareQuery = useQuery({
    queryKey: ['insights', 'compare', q],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: Array<{
            id: string;
            name: string;
            unit: string;
            wholesalePrice: number | null;
            minOrderQty: number;
            distanceKm: number;
            availableQty: number;
            qualityGrade: string;
            farmer: { farmName: string; locality: string; ratingAvg: number };
          }>;
        }>('/insights/compare', { params: q ? { q } : undefined })
      ).data.data,
  });

  return (
    <DashboardLayout title="Smart Price Comparison">
      <div className="space-y-4">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter crop (e.g. Tomato, Onion, Banana)..." className="max-w-sm" />
        {compareQuery.isLoading && <Spinner />}
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-soft bg-cream text-xs text-ink-muted">
              <tr>
                <th className="p-4">Crop</th>
                <th className="p-4">Farmer</th>
                <th className="p-4">Distance</th>
                <th className="p-4">Wholesale Price</th>
                <th className="p-4">MOQ</th>
                <th className="p-4">Stock</th>
                <th className="p-4">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-soft">
              {compareQuery.data?.map((r) => (
                <tr key={r.id}>
                  <td className="p-4 font-bold"><Link to={`/products/${r.id}`} className="hover:text-farm-green-dark">{r.name}</Link></td>
                  <td className="p-4 text-xs">{r.farmer.farmName} ({r.farmer.locality}) · {r.farmer.ratingAvg.toFixed(1)}★</td>
                  <td className="p-4"><Badge tone="amber">{r.distanceKm} km</Badge></td>
                  <td className="p-4 font-extrabold text-farm-green-dark">{r.wholesalePrice ? formatINR(r.wholesalePrice) : '—'} / {r.unit}</td>
                  <td className="p-4">{r.minOrderQty}</td>
                  <td className="p-4">{r.availableQty}</td>
                  <td className="p-4"><Badge tone="neutral">{r.qualityGrade}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </DashboardLayout>
  );
}

export function NegotiationsPage() {
  const qc = useQueryClient();
  const negQuery = useQuery({
    queryKey: ['negotiations'],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: Array<{
            id: string;
            rfqNumber: string;
            status: string;
            requestedQty: number;
            unit: string;
            listedWholesalePrice: number;
            currentUnitPrice: number;
            agreedUnitPrice: number | null;
            product: { name: string };
            farmer: { farmName: string };
          }>;
        }>('/negotiations')
      ).data.data,
  });

  const addrQuery = useQuery({
    queryKey: ['addresses'],
    queryFn: async () =>
      (await apiClient.get<{ success: true; data: Array<{ id: string }> }>('/addresses')).data.data,
  });

  const convertMut = useMutation({
    mutationFn: async (negId: string) => {
      const addrId = addrQuery.data?.[0]?.id;
      if (!addrId) throw new Error('Add a shop address in your Profile first.');
      return apiClient.post(`/negotiations/${negId}/convert-order`, {
        deliveryAddressId: addrId,
        paymentMethod: 'COD',
      });
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['negotiations'] }),
  });

  return (
    <DashboardLayout title="Price Negotiations (RFQ)">
      {negQuery.isLoading && <Spinner />}
      {negQuery.data?.length === 0 && (
        <EmptyState
          icon={<Handshake className="h-8 w-8" />}
          title="No negotiations yet"
          description="Open any bulk product to send a price negotiation request to the farmer."
          action={<Link to="/wholesaler/marketplace"><Button>Browse Bulk Produce</Button></Link>}
        />
      )}
      <div className="space-y-3">
        {negQuery.data?.map((n) => (
          <Card key={n.id} className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-bold">{n.rfqNumber} — {n.product.name}</p>
              <p className="text-xs text-ink-muted">
                {n.farmer.farmName} · {n.requestedQty} {n.unit} · Listed {formatINR(n.listedWholesalePrice)} → Offer {formatINR(n.currentUnitPrice)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={n.status === 'ACCEPTED' ? 'green' : n.status === 'REJECTED' ? 'red' : 'amber'}>{n.status}</Badge>
              {n.status === 'ACCEPTED' && (
                <Button size="sm" onClick={() => convertMut.mutate(n.id)} isLoading={convertMut.isPending}>
                  Convert to Order
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </DashboardLayout>
  );
}
