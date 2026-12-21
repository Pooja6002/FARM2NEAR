import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  Boxes,
  CheckCircle2,
  Download,
  Package,
  PlusCircle,
  ShoppingBag,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatINR, ORDER_STATUS_LABELS, type OrderStatus } from '@farm2near/shared';
import { apiClient, ApiClientError, downloadAuthenticatedFile } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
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

export function FarmerDashboardPage() {
  const { user } = useAuth();
  const kpiQuery = useQuery({
    queryKey: ['insights', 'farmer', 'kpis'],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: {
            totalProducts: number;
            availableStock: number;
            totalOrders: number;
            pendingOrders: number;
            completedSales: number;
            totalRevenue: number;
            pendingNegotiations: number;
            recentRequests: Array<{
              id: string;
              orderNumber: string;
              status: OrderStatus;
              totalAmount: number;
              buyer: { fullName: string; role: string };
            }>;
          };
        }>('/insights/farmer/kpis')
      ).data.data,
  });

  const d = kpiQuery.data;
  return (
    <DashboardLayout title="Farmer Dashboard">
      <div className="space-y-6">
        {user?.farmerProfile?.verificationStatus !== 'APPROVED' && (
          <Card className="border-accent/40 bg-accent-soft/60">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-bold text-accent-deep">Account Verification: {user?.farmerProfile?.verificationStatus}</p>
                <p className="text-xs text-ink-muted">
                  You can add products now as drafts. Live publishing unlocks after admin approval.
                </p>
              </div>
              <Link to="/farmer/profile">
                <Button size="sm" variant="secondary">Manage Profile</Button>
              </Link>
            </div>
          </Card>
        )}

        {kpiQuery.isLoading && <Spinner label="Loading farm metrics..." />}
        {kpiQuery.isError && <ErrorState message="Could not load dashboard metrics." onRetry={() => void kpiQuery.refetch()} />}

        {d && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { label: 'Total Products', value: d.totalProducts, icon: <Package className="h-5 w-5 text-farm-green" /> },
                { label: 'Available Stock', value: `${d.availableStock} units`, icon: <Boxes className="h-5 w-5 text-farm-green" /> },
                { label: 'Total Orders', value: d.totalOrders, icon: <ShoppingBag className="h-5 w-5 text-accent-deep" /> },
                { label: 'Pending Orders', value: d.pendingOrders, icon: <AlertTriangle className="h-5 w-5 text-accent-deep" /> },
                { label: 'Completed Sales', value: d.completedSales, icon: <CheckCircle2 className="h-5 w-5 text-farm-green" /> },
                { label: 'Total Revenue', value: formatINR(d.totalRevenue), icon: <Wallet className="h-5 w-5 text-farm-green-dark" /> },
              ].map((stat) => (
                <Card key={stat.label} className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-ink-muted">{stat.label}</p>
                    <p className="mt-1 text-2xl font-extrabold text-ink">{stat.value}</p>
                  </div>
                  <div className="rounded-2xl bg-cream p-3">{stat.icon}</div>
                </Card>
              ))}
            </div>

            <Card>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-ink">Recent Buyer Requests</h2>
                <Link to="/farmer/orders">
                  <Button variant="outline" size="sm">Manage Orders</Button>
                </Link>
              </div>
              {d.recentRequests.length === 0 ? (
                <EmptyState
                  title="No orders yet"
                  description="Once buyers place orders, they will appear here in real time."
                />
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border-soft text-xs text-ink-muted">
                      <tr>
                        <th className="py-2 pr-4">Order</th>
                        <th className="py-2 pr-4">Buyer</th>
                        <th className="py-2 pr-4">Status</th>
                        <th className="py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-soft/60">
                      {d.recentRequests.map((o) => (
                        <tr key={o.id}>
                          <td className="py-2.5 pr-4 font-semibold">{o.orderNumber}</td>
                          <td className="py-2.5 pr-4">{o.buyer.fullName} ({o.buyer.role})</td>
                          <td className="py-2.5 pr-4">
                            <Badge tone={o.status === 'COMPLETED' ? 'green' : o.status === 'CANCELLED' ? 'red' : 'amber'}>
                              {ORDER_STATUS_LABELS[o.status]}
                            </Badge>
                          </td>
                          <td className="py-2.5 text-right font-bold">{formatINR(o.totalAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}

export function FarmerProductsPage() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['products', 'mine'],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: Array<{
            id: string;
            name: string;
            nameTa: string | null;
            unit: string;
            retailPrice: number | null;
            wholesalePrice: number | null;
            status: string;
            inventory: { availableQty: number } | null;
            category: { name: string };
          }>;
        }>('/products/mine')
      ).data.data,
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/products/${id}`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['products', 'mine'] }),
  });

  return (
    <DashboardLayout title="My Products">
      <div className="space-y-4">
        <div className="flex justify-end">
          <Link to="/farmer/products/new">
            <Button>
              <PlusCircle className="h-4 w-4" /> Add Product
            </Button>
          </Link>
        </div>

        {query.isLoading && <Spinner />}
        {query.isError && <ErrorState message="Failed to load your products." onRetry={() => void query.refetch()} />}
        {query.data?.length === 0 && (
          <EmptyState
            title="No products listed yet"
            description="Add your first crop with retail & wholesale pricing and Tamil/Hindi names."
            action={<Link to="/farmer/products/new"><Button>Add Product</Button></Link>}
          />
        )}
        {query.data && query.data.length > 0 && (
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-soft bg-cream text-xs text-ink-muted">
                <tr>
                  <th className="p-4">Product</th>
                  <th className="p-4">Category</th>
                  <th className="p-4">Retail</th>
                  <th className="p-4">Wholesale</th>
                  <th className="p-4">Stock</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {query.data.map((p) => (
                  <tr key={p.id}>
                    <td className="p-4">
                      <p className="font-bold text-ink">{p.name}</p>
                      {p.nameTa && <p className="text-xs text-ink-muted">{p.nameTa}</p>}
                    </td>
                    <td className="p-4 text-ink-muted">{p.category.name}</td>
                    <td className="p-4">{p.retailPrice ? formatINR(p.retailPrice) : '—'}</td>
                    <td className="p-4">{p.wholesalePrice ? formatINR(p.wholesalePrice) : '—'}</td>
                    <td className="p-4 font-semibold">{p.inventory?.availableQty ?? 0} {p.unit}</td>
                    <td className="p-4">
                      <Badge tone={p.status === 'ACTIVE' ? 'green' : p.status === 'DRAFT' ? 'amber' : 'neutral'}>
                        {p.status}
                      </Badge>
                    </td>
                    <td className="p-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Remove "${p.name}" from your listings?`)) {
                            deleteMut.mutate(p.id);
                          }
                        }}
                        className="rounded-lg p-1.5 text-ink-muted hover:bg-red-50 hover:text-red-600 cursor-pointer"
                        aria-label={`Delete ${p.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}

export function FarmerAddProductPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: async () =>
      (await apiClient.get<{ success: true; data: Array<{ id: string; name: string; nameTa: string }> }>('/categories')).data.data,
  });

  const [categoryId, setCategoryId] = useState('');
  const [name, setName] = useState('');
  const [nameTa, setNameTa] = useState('');
  const [nameHi, setNameHi] = useState('');
  const [description, setDescription] = useState('');
  const [unit, setUnit] = useState('KG');
  const [retailPrice, setRetailPrice] = useState('40');
  const [wholesalePrice, setWholesalePrice] = useState('30');
  const [minOrderQty, setMinOrderQty] = useState('10');
  const [initialStock, setInitialStock] = useState('100');
  const [qualityGrade, setQualityGrade] = useState('GRADE_A');
  const [isOrganic, setIsOrganic] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const createMut = useMutation({
    mutationFn: async () => {
      const created = await apiClient.post<{
        success: true;
        data: { id: string; savedAsDraftBecauseUnverified: boolean };
      }>('/products', {
        categoryId: categoryId || categoriesQuery.data?.[0]?.id,
        name,
        nameTa: nameTa || undefined,
        nameHi: nameHi || undefined,
        description,
        listingMode: 'BOTH',
        unit,
        retailPrice: Number(retailPrice),
        wholesalePrice: Number(wholesalePrice),
        minOrderQty: Number(minOrderQty),
        initialStock: Number(initialStock),
        qualityGrade,
        isOrganic,
        status: 'ACTIVE',
      });

      if (imageFile) {
        const fd = new FormData();
        fd.append('file', imageFile);
        const uploaded = await apiClient.post<{
          success: true;
          data: { publicId: string; url: string; mimeType: string; bytes: number };
        }>('/uploads/image', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
        await apiClient.post(`/products/${created.data.data.id}/images`, {
          cloudinaryPublicId: uploaded.data.data.publicId,
          url: uploaded.data.data.url,
          mimeType: uploaded.data.data.mimeType,
          bytes: uploaded.data.data.bytes,
          isPrimary: true,
        });
      }
      return created.data.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['products', 'mine'] });
      navigate('/farmer/products');
    },
    onError: (e) => setErr(e instanceof ApiClientError ? e.message : 'Failed to create product.'),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    createMut.mutate();
  };

  return (
    <DashboardLayout title="Add Product">
      {categoriesQuery.isLoading && <Spinner label="Loading product categories..." />}
      {categoriesQuery.isError && (
        <ErrorState
          message="Could not load product categories."
          onRetry={() => void categoriesQuery.refetch()}
        />
      )}
      {categoriesQuery.data?.length === 0 && (
        <EmptyState
          title="Product categories are not set up yet"
          description="Contact the platform administrator to add categories before creating a listing."
        />
      )}
      {categoriesQuery.data && categoriesQuery.data.length > 0 && (
      <Card className="mx-auto max-w-2xl p-6">
        {err && <div className="mb-4 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{err}</div>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Category">
              <Select
                value={categoryId || categoriesQuery.data?.[0]?.id || ''}
                onChange={(e) => setCategoryId(e.target.value)}
                required
              >
                {categoriesQuery.data?.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.nameTa})</option>
                ))}
              </Select>
            </Field>
            <Field label="Unit">
              <Select value={unit} onChange={(e) => setUnit(e.target.value)}>
                {['KG', 'GRAM', 'PIECE', 'BUNCH', 'DOZEN', 'QUINTAL', 'CRATE', 'SACK'].map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Product Name (English)">
            <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Country Tomato" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tamil Name (optional)">
              <Input value={nameTa} onChange={(e) => setNameTa(e.target.value)} placeholder="நாட்டு தக்காளி" />
            </Field>
            <Field label="Hindi Name (optional)">
              <Input value={nameHi} onChange={(e) => setNameHi(e.target.value)} placeholder="देसी टमाटर" />
            </Field>
          </div>

          <Field label="Description">
            <Textarea required minLength={5} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Freshly harvested produce..." />
          </Field>

          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Retail Price (₹)"><Input type="number" required min={1} step={0.5} value={retailPrice} onChange={(e) => setRetailPrice(e.target.value)} /></Field>
            <Field label="Bulk Price (₹)"><Input type="number" required min={1} step={0.5} value={wholesalePrice} onChange={(e) => setWholesalePrice(e.target.value)} /></Field>
            <Field label="Bulk MOQ"><Input type="number" required min={1} step={0.5} value={minOrderQty} onChange={(e) => setMinOrderQty(e.target.value)} /></Field>
            <Field label="Initial Stock"><Input type="number" required min={0} step={0.5} value={initialStock} onChange={(e) => setInitialStock(e.target.value)} /></Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Quality Grade">
              <Select value={qualityGrade} onChange={(e) => setQualityGrade(e.target.value)}>
                {['PREMIUM', 'GRADE_A', 'GRADE_B', 'STANDARD', 'ORGANIC_CERTIFIED'].map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </Select>
            </Field>
            <Field label="Product Photo (JPEG/PNG/WebP, max 5MB)">
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-border-soft bg-cream px-3 py-2 text-xs text-ink-muted hover:border-farm-green">
                <Upload className="h-4 w-4 text-farm-green" />
                <span className="truncate">{imageFile ? imageFile.name : 'Choose image (uses dev-local if Cloudinary unset)'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </Field>
          </div>

          <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
            <input type="checkbox" checked={isOrganic} onChange={(e) => setIsOrganic(e.target.checked)} className="accent-farm-green" />
            Certified Organic Produce
          </label>

          <div className="flex gap-3 pt-2">
            <Button type="submit" isLoading={createMut.isPending}>Save Product</Button>
            <Button type="button" variant="outline" onClick={() => navigate('/farmer/products')}>Cancel</Button>
          </div>
        </form>
      </Card>
      )}
    </DashboardLayout>
  );
}

export function FarmerInventoryPage() {
  const qc = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const query = useQuery({
    queryKey: ['inventory', 'mine'],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: Array<{
            id: string;
            productId: string;
            availableQty: number;
            reservedQty: number;
            lowStockThreshold: number;
            isLowStock: boolean;
            product: { id: string; name: string; unit: string; status: string };
          }>;
        }>('/inventory/mine')
      ).data.data,
  });

  const updateMut = useMutation({
    mutationFn: async ({ productId, qty }: { productId: string; qty: number }) =>
      apiClient.patch(`/inventory/${productId}`, { availableQty: qty, reason: 'Farmer dashboard update' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['inventory', 'mine'] }),
  });

  return (
    <DashboardLayout title="Manage Inventory">
      {query.isLoading && <Spinner />}
      {query.data && query.data.length === 0 && (
        <EmptyState title="No inventory items" description="Add products first to track real-time stock." />
      )}
      {query.data && query.data.length > 0 && (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-soft bg-cream text-xs text-ink-muted">
              <tr>
                <th className="p-4">Product</th>
                <th className="p-4">Available</th>
                <th className="p-4">Reserved</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Update Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-soft">
              {query.data.map((inv) => (
                <tr key={inv.id}>
                  <td className="p-4 font-bold">{inv.product.name}</td>
                  <td className="p-4">{inv.availableQty} {inv.product.unit}</td>
                  <td className="p-4 text-ink-muted">{inv.reservedQty} {inv.product.unit}</td>
                  <td className="p-4">
                    <Badge tone={inv.isLowStock ? 'amber' : 'green'}>
                      {inv.isLowStock ? 'Low Stock' : 'Healthy'}
                    </Badge>
                  </td>
                  <td className="p-4">
                    <div className="flex items-center justify-end gap-2">
                      <Input
                        type="number"
                        min={0}
                        step={0.5}
                        className="w-24"
                        value={drafts[inv.productId] ?? String(inv.availableQty)}
                        onChange={(e) => setDrafts((d) => ({ ...d, [inv.productId]: e.target.value }))}
                      />
                      <Button
                        size="sm"
                        isLoading={updateMut.isPending}
                        onClick={() =>
                          updateMut.mutate({
                            productId: inv.productId,
                            qty: Number(drafts[inv.productId] ?? inv.availableQty),
                          })
                        }
                      >
                        Save
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </DashboardLayout>
  );
}

export function FarmerOrdersPage() {
  const qc = useQueryClient();
  const ordersQuery = useQuery({
    queryKey: ['orders', 'farmer'],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: Array<{
            id: string;
            orderNumber: string;
            orderType: string;
            status: OrderStatus;
            totalAmount: number;
            paymentMethod: string;
            paymentStatus: string;
            buyer: { fullName: string; role: string };
            items: Array<{ id: string; productNameSnapshot: string; orderedQty: number; unitSnapshot: string }>;
          }>;
        }>('/orders?role=seller')
      ).data.data,
  });

  const statusMut = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: OrderStatus }) =>
      apiClient.patch(`/orders/${id}/status`, { status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['orders', 'farmer'] }),
  });

  const nextFarmerAction = (status: OrderStatus): { label: string; to: OrderStatus } | null => {
    switch (status) {
      case 'ORDER_PLACED':
      case 'FARMER_CONFIRMATION_PENDING':
        return { label: 'Accept Order', to: 'ACCEPTED' };
      case 'ACCEPTED':
        return { label: 'Start Preparing', to: 'PREPARING_ORDER' };
      case 'PREPARING_ORDER':
        return { label: 'Out for Delivery', to: 'OUT_FOR_DELIVERY' };
      case 'READY_FOR_PICKUP':
      case 'OUT_FOR_DELIVERY':
        return { label: 'Mark Delivered', to: 'DELIVERED' };
      default:
        return null;
    }
  };

  return (
    <DashboardLayout title="Incoming Orders">
      {ordersQuery.isLoading && <Spinner />}
      {ordersQuery.data?.length === 0 && (
        <EmptyState title="No orders yet" description="Orders from nearby consumers and wholesalers will appear here." />
      )}
      <div className="space-y-4">
        {ordersQuery.data?.map((o) => {
          const action = nextFarmerAction(o.status);
          return (
            <Card key={o.id} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-ink">{o.orderNumber} <span className="text-xs font-normal text-ink-muted">· {o.orderType}</span></p>
                  <p className="text-xs text-ink-muted">Buyer: {o.buyer.fullName} ({o.buyer.role}) · {o.paymentMethod} ({o.paymentStatus})</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={o.status === 'COMPLETED' ? 'green' : o.status === 'CANCELLED' ? 'red' : 'amber'}>
                    {ORDER_STATUS_LABELS[o.status]}
                  </Badge>
                  <span className="font-extrabold text-farm-green-dark">{formatINR(o.totalAmount)}</span>
                </div>
              </div>
              <div className="text-xs text-ink-muted">
                {o.items.map((it) => `${it.productNameSnapshot} (${it.orderedQty} ${it.unitSnapshot})`).join(', ')}
              </div>
              <div className="flex flex-wrap gap-2">
                {action && (
                  <Button size="sm" onClick={() => statusMut.mutate({ id: o.id, status: action.to })} isLoading={statusMut.isPending}>
                    {action.label}
                  </Button>
                )}
                {(o.status === 'ORDER_PLACED' || o.status === 'ACCEPTED') && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => statusMut.mutate({ id: o.id, status: 'CANCELLED' })}
                  >
                    Reject / Cancel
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
            </Card>
          );
        })}
      </div>
    </DashboardLayout>
  );
}

export function FarmerEarningsPage() {
  const query = useQuery({
    queryKey: ['payments', 'farmer', 'earnings'],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: {
            grossRevenue: number;
            completedRevenue: number;
            totalRefunded: number;
            netRevenue: number;
            monthlySeries: Array<{ month: string; revenue: number }>;
          };
        }>('/payments/farmer/earnings')
      ).data.data,
  });

  const d = query.data;
  return (
    <DashboardLayout title="Earnings & Transactions">
      {query.isLoading && <Spinner />}
      {d && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-4">
            <Card><p className="text-xs text-ink-muted">Gross Revenue</p><p className="mt-1 text-2xl font-extrabold">{formatINR(d.grossRevenue)}</p></Card>
            <Card><p className="text-xs text-ink-muted">Completed Sales</p><p className="mt-1 text-2xl font-extrabold text-farm-green-dark">{formatINR(d.completedRevenue)}</p></Card>
            <Card><p className="text-xs text-ink-muted">Refunded</p><p className="mt-1 text-2xl font-extrabold text-accent-deep">{formatINR(d.totalRefunded)}</p></Card>
            <Card><p className="text-xs text-ink-muted">Net Revenue</p><p className="mt-1 text-2xl font-extrabold">{formatINR(d.netRevenue)}</p></Card>
          </div>
          <Card>
            <h2 className="text-lg font-bold mb-4">Monthly Revenue Trend</h2>
            {d.monthlySeries.length === 0 ? (
              <p className="text-sm text-ink-muted">No revenue recorded yet.</p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={d.monthlySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="revenue" fill="#2E7D32" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        </div>
      )}
    </DashboardLayout>
  );
}

export function NotificationsPage() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['notifications'],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: Array<{ id: string; type: string; title: string; body: string; isRead: boolean; createdAt: string }>;
        }>('/notifications')
      ).data.data,
  });

  const markAllMut = useMutation({
    mutationFn: async () => apiClient.patch('/notifications/read-all'),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  return (
    <DashboardLayout title="Notifications">
      <div className="space-y-4">
        <div className="flex justify-end">
          <Button variant="outline" size="sm" onClick={() => markAllMut.mutate()}>
            Mark all as read
          </Button>
        </div>
        {query.isLoading && <Spinner />}
        {query.data?.length === 0 && (
          <EmptyState icon={<Bell className="h-8 w-8" />} title="All caught up" description="New order, negotiation, and delivery notifications appear here." />
        )}
        <div className="space-y-2.5">
          {query.data?.map((n) => (
            <Card key={n.id} className={n.isRead ? 'opacity-80' : 'border-farm-green/40 bg-farm-green-light/30'}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-ink">{n.title}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">{n.body}</p>
                </div>
                <Badge tone="neutral">{n.type}</Badge>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
