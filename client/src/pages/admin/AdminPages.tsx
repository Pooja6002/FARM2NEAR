import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatINR, ORDER_STATUS_LABELS, type OrderStatus } from '@farm2near/shared';
import { apiClient, downloadAuthenticatedFile } from '../../api/client';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Spinner, Textarea } from '../../components/ui/Primitives';

interface ProductCategoryDto {
  id: string;
  slug: string;
  name: string;
  nameTa: string;
  nameHi: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
}

interface CategoryForm {
  slug: string;
  name: string;
  nameTa: string;
  nameHi: string;
  description: string;
  sortOrder: string;
}

const EMPTY_CATEGORY_FORM: CategoryForm = {
  slug: '',
  name: '',
  nameTa: '',
  nameHi: '',
  description: '',
  sortOrder: '0',
};

export function AdminCategoriesPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<CategoryForm>(EMPTY_CATEGORY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ['admin', 'categories'],
    queryFn: async () =>
      (await apiClient.get<{ success: true; data: ProductCategoryDto[] }>('/categories/manage'))
        .data.data,
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: Omit<CategoryForm, 'sortOrder'> & { sortOrder: number }) => {
      const body = {
        ...payload,
        description: payload.description.trim() || undefined,
      };
      return editingId
        ? apiClient.patch(`/categories/${editingId}`, body)
        : apiClient.post('/categories', body);
    },
    onSuccess: () => {
      setForm(EMPTY_CATEGORY_FORM);
      setEditingId(null);
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] });
      void queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
    onError: (error) => {
      setFormError(error instanceof Error ? error.message : 'Could not save this category.');
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiClient.patch(`/categories/${id}`, { isActive }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] });
      void queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    saveMutation.mutate({
      ...form,
      slug: form.slug.trim().toLowerCase(),
      name: form.name.trim(),
      nameTa: form.nameTa.trim(),
      nameHi: form.nameHi.trim(),
      sortOrder: Number(form.sortOrder),
    });
  };

  const startEditing = (category: ProductCategoryDto) => {
    setEditingId(category.id);
    setForm({
      slug: category.slug,
      name: category.name,
      nameTa: category.nameTa,
      nameHi: category.nameHi,
      description: category.description ?? '',
      sortOrder: String(category.sortOrder),
    });
    setFormError(null);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setForm(EMPTY_CATEGORY_FORM);
    setFormError(null);
  };

  return (
    <DashboardLayout title="Product Categories">
      <div className="space-y-6">
        <Card className="mx-auto max-w-3xl">
          <h2 className="text-lg font-bold">
            {editingId ? 'Edit Category' : 'Add Category'}
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Categories are shown to farmers when they create product listings.
          </p>
          {formError && <ErrorState message={formError} />}
          {saveMutation.isError && !formError && (
            <ErrorState message="Could not save this category. Please try again." />
          )}
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="URL slug">
                <Input
                  required
                  minLength={2}
                  maxLength={60}
                  pattern="[a-z0-9-]+"
                  value={form.slug}
                  onChange={(event) => setForm({ ...form, slug: event.target.value })}
                  placeholder="vegetables"
                />
              </Field>
              <Field label="Sort order">
                <Input
                  type="number"
                  min={0}
                  max={999}
                  required
                  value={form.sortOrder}
                  onChange={(event) => setForm({ ...form, sortOrder: event.target.value })}
                />
              </Field>
              <Field label="Name (English)">
                <Input
                  required
                  minLength={2}
                  maxLength={80}
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
              </Field>
              <Field label="Name (Tamil)">
                <Input
                  required
                  maxLength={80}
                  value={form.nameTa}
                  onChange={(event) => setForm({ ...form, nameTa: event.target.value })}
                />
              </Field>
              <Field label="Name (Hindi)">
                <Input
                  required
                  maxLength={80}
                  value={form.nameHi}
                  onChange={(event) => setForm({ ...form, nameHi: event.target.value })}
                />
              </Field>
            </div>
            <Field label="Description (optional)">
              <Textarea
                maxLength={300}
                rows={2}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </Field>
            <div className="flex gap-2">
              <Button type="submit" isLoading={saveMutation.isPending}>
                {editingId ? 'Save Changes' : 'Create Category'}
              </Button>
              {editingId && (
                <Button type="button" variant="outline" onClick={cancelEditing}>
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </Card>

        {categoriesQuery.isLoading && <Spinner label="Loading categories..." />}
        {categoriesQuery.isError && (
          <ErrorState
            message="Could not load categories."
            onRetry={() => void categoriesQuery.refetch()}
          />
        )}
        {categoriesQuery.data?.length === 0 && (
          <EmptyState
            title="No categories yet"
            description="Create the first category above. It will then be available on the farmer product form."
          />
        )}
        {categoriesQuery.data && categoriesQuery.data.length > 0 && (
          <div className="space-y-3">
            {statusMutation.isError && (
              <ErrorState message="Could not update category status. Please try again." />
            )}
            {categoriesQuery.data.map((category) => (
              <Card
                key={category.id}
                className="flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <p className="font-bold">{category.name}</p>
                  <p className="text-sm text-ink-muted">
                    {category.nameTa} · {category.nameHi} · {category.slug}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={category.isActive ? 'green' : 'neutral'}>
                    {category.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                  <Button size="sm" variant="outline" onClick={() => startEditing(category)}>
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant={category.isActive ? 'danger' : 'primary'}
                    disabled={statusMutation.isPending}
                    onClick={() =>
                      statusMutation.mutate({ id: category.id, isActive: !category.isActive })
                    }
                  >
                    {category.isActive ? 'Deactivate' : 'Activate'}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

export function AdminDashboardPage() {
  const query = useQuery({
    queryKey: ['admin', 'analytics', 'overview'],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: {
            totalFarmers: number;
            totalWholesalers: number;
            totalConsumers: number;
            totalProducts: number;
            totalOrders: number;
            totalTransactionValue: number;
            pendingVerifications: number;
            openDisputes: number;
            popularCrops: Array<{ name: string; qty: number }>;
            activeLocations: Array<{ district: string; orderCount: number }>;
            monthlySalesTrends: Array<{ month: string; value: number }>;
          };
        }>('/admin/analytics/overview')
      ).data.data,
  });

  const d = query.data;
  return (
    <DashboardLayout title="Admin Dashboard">
      {query.isLoading && <Spinner />}
      {query.isError && <ErrorState message="Could not load admin analytics." />}
      {d && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card><p className="text-xs text-ink-muted">Farmers</p><p className="mt-1 text-2xl font-extrabold">{d.totalFarmers}</p></Card>
            <Card><p className="text-xs text-ink-muted">Wholesalers</p><p className="mt-1 text-2xl font-extrabold">{d.totalWholesalers}</p></Card>
            <Card><p className="text-xs text-ink-muted">Consumers</p><p className="mt-1 text-2xl font-extrabold">{d.totalConsumers}</p></Card>
            <Card><p className="text-xs text-ink-muted">Transaction Value</p><p className="mt-1 text-2xl font-extrabold text-farm-green-dark">{formatINR(d.totalTransactionValue)}</p></Card>
            <Card><p className="text-xs text-ink-muted">Total Products</p><p className="mt-1 text-2xl font-extrabold">{d.totalProducts}</p></Card>
            <Card><p className="text-xs text-ink-muted">Total Orders</p><p className="mt-1 text-2xl font-extrabold">{d.totalOrders}</p></Card>
            <Card><p className="text-xs text-ink-muted">Pending Verifications</p><p className="mt-1 text-2xl font-extrabold text-accent-deep">{d.pendingVerifications}</p></Card>
            <Card><p className="text-xs text-ink-muted">Open Disputes</p><p className="mt-1 text-2xl font-extrabold text-red-600">{d.openDisputes}</p></Card>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void downloadAuthenticatedFile('/admin/export/orders', 'farm2near-orders.csv')}
            >
              <Download className="h-4 w-4" /> Export Orders CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void downloadAuthenticatedFile('/admin/export/users', 'farm2near-users.csv')}
            >
              <Download className="h-4 w-4" /> Export Users CSV
            </Button>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <h2 className="text-base font-bold mb-3">Popular Crops</h2>
              {d.popularCrops.length === 0 ? (
                <p className="text-sm text-ink-muted">No order data yet.</p>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={d.popularCrops}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="qty" fill="#2E7D32" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
            <Card>
              <h2 className="text-base font-bold mb-3">Monthly Sales Trend</h2>
              {d.monthlySalesTrends.length === 0 ? (
                <p className="text-sm text-ink-muted">No confirmed monthly trends yet.</p>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={d.monthlySalesTrends}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="month" />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="value" fill="#E76F51" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

export function AdminUsersPage() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: Array<{ id: string; email: string; fullName: string; role: string; accountStatus: string }>;
        }>('/admin/users')
      ).data.data,
  });

  const statusMut = useMutation({
    mutationFn: async ({ id, accountStatus }: { id: string; accountStatus: 'ACTIVE' | 'SUSPENDED' }) =>
      apiClient.patch(`/admin/users/${id}/status`, { accountStatus, reason: `Admin updated to ${accountStatus}` }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  });

  return (
    <DashboardLayout title="User Management">
      {query.isLoading && <Spinner />}
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border-soft bg-cream text-xs text-ink-muted">
            <tr>
              <th className="p-4">Name</th>
              <th className="p-4">Email</th>
              <th className="p-4">Role</th>
              <th className="p-4">Status</th>
              <th className="p-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-soft">
            {query.data?.map((u) => (
              <tr key={u.id}>
                <td className="p-4 font-bold">{u.fullName}</td>
                <td className="p-4 text-ink-muted">{u.email}</td>
                <td className="p-4"><Badge tone="neutral">{u.role}</Badge></td>
                <td className="p-4"><Badge tone={u.accountStatus === 'ACTIVE' ? 'green' : 'red'}>{u.accountStatus}</Badge></td>
                <td className="p-4 text-right">
                  {u.role !== 'ADMIN' && (
                    <Button
                      size="sm"
                      variant={u.accountStatus === 'ACTIVE' ? 'outline' : 'primary'}
                      onClick={() =>
                        statusMut.mutate({
                          id: u.id,
                          accountStatus: u.accountStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                        })
                      }
                    >
                      {u.accountStatus === 'ACTIVE' ? 'Suspend' : 'Reactivate'}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </DashboardLayout>
  );
}

export function AdminVerificationsPage() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['admin', 'verifications'],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: Array<{
            id: string;
            docType: string;
            status: string;
            farmerProfile: { farmName: string; locality: string; user: { fullName: string; email: string } };
          }>;
        }>('/admin/verifications')
      ).data.data,
  });

  const reviewMut = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'APPROVED' | 'REJECTED' }) =>
      apiClient.patch(`/admin/verifications/${id}`, { status, adminNotes: `Reviewed: ${status}` }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin', 'verifications'] }),
  });

  return (
    <DashboardLayout title="Farmer Verification Queue">
      {query.isLoading && <Spinner />}
      {query.data?.length === 0 && <EmptyState title="No verification requests" description="All farmers are reviewed." />}
      <div className="space-y-3">
        {query.data?.map((v) => (
          <Card key={v.id} className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-bold">{v.farmerProfile.farmName} ({v.farmerProfile.locality})</p>
              <p className="text-xs text-ink-muted">{v.farmerProfile.user.fullName} · {v.farmerProfile.user.email} · Doc: {v.docType}</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={v.status === 'APPROVED' ? 'green' : v.status === 'REJECTED' ? 'red' : 'amber'}>{v.status}</Badge>
              {v.status === 'PENDING' && (
                <>
                  <Button size="sm" onClick={() => reviewMut.mutate({ id: v.id, status: 'APPROVED' })}>Approve</Button>
                  <Button size="sm" variant="outline" onClick={() => reviewMut.mutate({ id: v.id, status: 'REJECTED' })}>Reject</Button>
                </>
              )}
            </div>
          </Card>
        ))}
      </div>
    </DashboardLayout>
  );
}

export function AdminProductsPage() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['admin', 'products'],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: Array<{
            id: string;
            name: string;
            status: string;
            retailPrice: number | null;
            availableQty: number;
            farmer: { farmName: string; verificationStatus: string };
            category: { name: string };
          }>;
        }>('/admin/products')
      ).data.data,
  });

  const modMut = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'ACTIVE' | 'REMOVED_BY_ADMIN' }) =>
      apiClient.patch(`/admin/products/${id}/moderate`, { status, reason: `Moderation action: ${status}` }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin', 'products'] }),
  });

  return (
    <DashboardLayout title="Product Management">
      {query.isLoading && <Spinner />}
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border-soft bg-cream text-xs text-ink-muted">
            <tr>
              <th className="p-4">Product</th>
              <th className="p-4">Farmer</th>
              <th className="p-4">Price</th>
              <th className="p-4">Stock</th>
              <th className="p-4">Status</th>
              <th className="p-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-soft">
            {query.data?.map((p) => (
              <tr key={p.id}>
                <td className="p-4 font-bold">{p.name}</td>
                <td className="p-4 text-xs">{p.farmer.farmName} ({p.farmer.verificationStatus})</td>
                <td className="p-4">{p.retailPrice ? formatINR(p.retailPrice) : '—'}</td>
                <td className="p-4">{p.availableQty}</td>
                <td className="p-4"><Badge tone={p.status === 'ACTIVE' ? 'green' : p.status === 'REMOVED_BY_ADMIN' ? 'red' : 'amber'}>{p.status}</Badge></td>
                <td className="p-4 text-right">
                  {p.status !== 'REMOVED_BY_ADMIN' ? (
                    <Button size="sm" variant="outline" onClick={() => modMut.mutate({ id: p.id, status: 'REMOVED_BY_ADMIN' })}>Remove</Button>
                  ) : (
                    <Button size="sm" onClick={() => modMut.mutate({ id: p.id, status: 'ACTIVE' })}>Restore</Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </DashboardLayout>
  );
}

export function AdminOrdersPage() {
  const query = useQuery({
    queryKey: ['orders', 'admin'],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: Array<{ id: string; orderNumber: string; orderType: string; status: OrderStatus; totalAmount: number; buyer: { fullName: string }; farmer: { farmName: string } }>;
        }>('/orders')
      ).data.data,
  });

  return (
    <DashboardLayout title="Order Management">
      {query.isLoading && <Spinner />}
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border-soft bg-cream text-xs text-ink-muted">
            <tr>
              <th className="p-4">Order</th>
              <th className="p-4">Type</th>
              <th className="p-4">Buyer</th>
              <th className="p-4">Farmer</th>
              <th className="p-4">Status</th>
              <th className="p-4 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-soft">
            {query.data?.map((o) => (
              <tr key={o.id}>
                <td className="p-4 font-bold">{o.orderNumber}</td>
                <td className="p-4">{o.orderType}</td>
                <td className="p-4">{o.buyer.fullName}</td>
                <td className="p-4">{o.farmer.farmName}</td>
                <td className="p-4"><Badge tone="amber">{ORDER_STATUS_LABELS[o.status]}</Badge></td>
                <td className="p-4 text-right font-bold">{formatINR(o.totalAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </DashboardLayout>
  );
}

export function AdminDisputesPage() {
  const qc = useQueryClient();
  const disputesQuery = useQuery({
    queryKey: ['admin', 'disputes'],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: Array<{ id: string; ticketNumber: string; reason: string; status: string; order: { orderNumber: string } }>;
        }>('/admin/disputes')
      ).data.data,
  });
  const reportsQuery = useQuery({
    queryKey: ['admin', 'reports'],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: Array<{ id: string; targetType: string; reason: string; status: string }>;
        }>('/admin/reports')
      ).data.data,
  });

  const resolveMut = useMutation({
    mutationFn: async (id: string) =>
      apiClient.patch(`/admin/disputes/${id}/resolve`, {
        status: 'RESOLVED_NO_ACTION',
        resolutionNotes: 'Reviewed and resolved by admin.',
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin', 'disputes'] }),
  });

  return (
    <DashboardLayout title="Disputes & Fraud Reports">
      <div className="space-y-6">
        <Card>
          <h2 className="text-lg font-bold mb-3">Order Disputes</h2>
          {disputesQuery.data?.length === 0 ? (
            <p className="text-sm text-ink-muted">No active disputes.</p>
          ) : (
            <div className="space-y-2">
              {disputesQuery.data?.map((d) => (
                <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-cream p-3">
                  <div>
                    <p className="font-bold text-sm">{d.ticketNumber} · {d.order.orderNumber}</p>
                    <p className="text-xs text-ink-muted">{d.reason}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone="amber">{d.status}</Badge>
                    {d.status === 'OPEN' && <Button size="sm" onClick={() => resolveMut.mutate(d.id)}>Resolve</Button>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card>
          <h2 className="text-lg font-bold mb-3">Reported Users & Listings</h2>
          {reportsQuery.data?.length === 0 ? (
            <p className="text-sm text-ink-muted">No reports submitted.</p>
          ) : (
            <div className="space-y-2">
              {reportsQuery.data?.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-xl bg-cream p-3 text-sm">
                  <span><strong>{r.targetType}:</strong> {r.reason}</span>
                  <Badge tone="neutral">{r.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </DashboardLayout>
  );
}

export function AdminAnalyticsPage() {
  const dsQuery = useQuery({
    queryKey: ['insights', 'demand-supply'],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: true;
          data: Array<{ name: string; supplyQty: number; demandQty: number; activeListings: number }>;
        }>('/insights/demand-supply')
      ).data.data,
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

  const trendChart = (trendsQuery.data?.indicativeSeries ?? [])
    .filter((r) => r.cropKey === 'tomato-local')
    .slice(-14)
    .map((r) => ({
      date: r.date.slice(5),
      indicative: r.avgPrice,
      confirmed: trendsQuery.data?.confirmedSeries.find((c) => c.date === r.date)?.avgPrice ?? null,
    }));

  return (
    <DashboardLayout title="Platform Analytics & Market Insights">
      <div className="space-y-6">
        <Card>
          <h2 className="text-lg font-bold mb-1">Demand vs Supply by Category</h2>
          <p className="text-xs text-ink-muted mb-4">Live inventory supply compared to ordered quantities.</p>
          {dsQuery.isLoading && <Spinner />}
          {dsQuery.data && (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dsQuery.data}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="supplyQty" name="Available Supply" fill="#2E7D32" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="demandQty" name="Ordered Demand" fill="#E76F51" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card>
          <h2 className="text-lg font-bold mb-1">Indicative vs Confirmed Price Trends</h2>
          <p className="text-xs text-ink-muted mb-4">{trendsQuery.data?.disclaimer}</p>
          {trendsQuery.isLoading && <Spinner />}
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="indicative" name="Indicative Market (Ref)" stroke="#E76F51" strokeDasharray="5 5" dot={false} />
                <Line type="monotone" dataKey="confirmed" name="Confirmed FARM2NEAR Orders" stroke="#2E7D32" strokeWidth={2} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </DashboardLayout>
  );
}
