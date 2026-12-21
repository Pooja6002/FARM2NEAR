import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, MapPin, Trash2 } from 'lucide-react';
import { CHENNAI_DEFAULT_CENTER } from '@farm2near/shared';
import { apiClient, ApiClientError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Badge, Button, Card, EmptyState, Field, Input, Select, Textarea } from '../components/ui/Primitives';

interface AddressDto {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  locality: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
  latitude: number;
  longitude: number;
  isDefault: boolean;
}

export function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const qc = useQueryClient();

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [preferredLanguage, setPreferredLanguage] = useState<'EN' | 'TA' | 'HI'>(user?.preferredLanguage ?? 'EN');
  const [farmName, setFarmName] = useState(user?.farmerProfile?.farmName ?? '');
  const [farmNameTa, setFarmNameTa] = useState(user?.farmerProfile?.farmNameTa ?? '');
  const [bio, setBio] = useState(user?.farmerProfile?.bio ?? '');
  const [deliveryRadiusKm, setDeliveryRadiusKm] = useState(String(user?.farmerProfile?.deliveryRadiusKm ?? 20));
  const [businessName, setBusinessName] = useState(user?.buyerProfile?.businessName ?? '');
  const [preferredRadiusKm, setPreferredRadiusKm] = useState(String(user?.buyerProfile?.preferredRadiusKm ?? 20));
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrLine1, setAddrLine1] = useState('');
  const [addrLocality, setAddrLocality] = useState('');
  const [addrPincode, setAddrPincode] = useState('600020');

  const addressesQuery = useQuery({
    queryKey: ['addresses'],
    queryFn: async () => {
      const res = await apiClient.get<{ success: true; data: AddressDto[] }>('/addresses');
      return res.data.data;
    },
  });

  const saveProfileMutation = useMutation({
    mutationFn: async () => {
      await apiClient.patch('/users/me', {
        fullName,
        phone: phone || null,
        preferredLanguage,
        ...(user?.role === 'FARMER'
          ? {
              farmerProfile: {
                farmName,
                farmNameTa: farmNameTa || null,
                bio: bio || null,
                deliveryRadiusKm: Number(deliveryRadiusKm),
              },
            }
          : {}),
        ...(user?.role === 'WHOLESALER' || user?.role === 'CONSUMER'
          ? {
              buyerProfile: {
                ...(user.role === 'WHOLESALER' ? { businessName: businessName || null } : {}),
                preferredRadiusKm: Number(preferredRadiusKm),
              },
            }
          : {}),
      });
    },
    onSuccess: async () => {
      setSaveErr(null);
      setSaveMsg('Profile updated successfully.');
      await refreshUser();
    },
    onError: (err) => {
      setSaveMsg(null);
      setSaveErr(err instanceof ApiClientError ? err.message : 'Failed to save profile.');
    },
  });

  const addAddressMutation = useMutation({
    mutationFn: async () => {
      await apiClient.post('/addresses', {
        label: addrLabel,
        recipientName: user?.fullName || 'Recipient',
        phone: user?.phone || '+919840000000',
        line1: addrLine1,
        locality: addrLocality,
        city: 'Chennai',
        district: 'Chennai',
        state: 'Tamil Nadu',
        pincode: addrPincode,
        latitude: CHENNAI_DEFAULT_CENTER.lat,
        longitude: CHENNAI_DEFAULT_CENTER.lng,
        isDefault: true,
      });
    },
    onSuccess: () => {
      setAddrLine1('');
      setAddrLocality('');
      void qc.invalidateQueries({ queryKey: ['addresses'] });
    },
  });

  const deleteAddressMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`/addresses/${id}`);
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['addresses'] }),
  });

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    saveProfileMutation.mutate();
  };

  return (
    <DashboardLayout title="Profile & Addresses">
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-lg font-bold text-ink">Account Details</h2>
          {saveMsg && (
            <div className="mt-3 flex items-center gap-2 rounded-xl bg-farm-green-light px-3 py-2 text-sm text-farm-green-dark">
              <CheckCircle2 className="h-4 w-4" />
              {saveMsg}
            </div>
          )}
          {saveErr && (
            <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{saveErr}</div>
          )}
          <form onSubmit={handleSave} className="mt-4 space-y-4">
            <Field label="Full Name">
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Phone">
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+919840000000" />
              </Field>
              <Field label="Language">
                <Select
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value as 'EN' | 'TA' | 'HI')}
                >
                  <option value="EN">English</option>
                  <option value="TA">தமிழ் (Tamil)</option>
                  <option value="HI">हिन्दी (Hindi)</option>
                </Select>
              </Field>
            </div>

            {user?.role === 'FARMER' && (
              <>
                <Field label="Farm Name">
                  <Input value={farmName} onChange={(e) => setFarmName(e.target.value)} required />
                </Field>
                <Field label="Farm Name (Tamil)">
                  <Input value={farmNameTa} onChange={(e) => setFarmNameTa(e.target.value)} />
                </Field>
                <Field label="About Your Farm">
                  <Textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
                </Field>
                <Field label="Delivery Radius (km)">
                  <Select value={deliveryRadiusKm} onChange={(e) => setDeliveryRadiusKm(e.target.value)}>
                    <option value="5">5 km</option>
                    <option value="10">10 km</option>
                    <option value="20">20 km</option>
                    <option value="50">50 km</option>
                  </Select>
                </Field>
              </>
            )}

            {user?.role === 'WHOLESALER' && (
              <Field label="Business / Shop Name">
                <Input value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
              </Field>
            )}

            {(user?.role === 'WHOLESALER' || user?.role === 'CONSUMER') && (
              <Field label="Preferred Discovery Radius (km)">
                <Select value={preferredRadiusKm} onChange={(e) => setPreferredRadiusKm(e.target.value)}>
                  <option value="5">5 km</option>
                  <option value="10">10 km</option>
                  <option value="20">20 km</option>
                  <option value="50">50 km</option>
                </Select>
              </Field>
            )}

            <Button type="submit" isLoading={saveProfileMutation.isPending}>
              Save Profile
            </Button>
          </form>
        </Card>

        <Card>
          <h2 className="text-lg font-bold text-ink">Saved Addresses</h2>
          <div className="mt-4 space-y-3">
            {addressesQuery.data?.length === 0 && (
              <EmptyState
                icon={<MapPin className="h-8 w-8" />}
                title="No saved addresses yet"
                description="Add a delivery or pickup address around Chennai for accurate distance matching."
              />
            )}
            {addressesQuery.data?.map((addr) => (
              <div
                key={addr.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-border-soft bg-cream/60 p-3.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-ink">{addr.label}</span>
                    {addr.isDefault && <Badge tone="green">Default</Badge>}
                  </div>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {addr.line1}, {addr.locality}, {addr.city} - {addr.pincode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => deleteAddressMutation.mutate(addr.id)}
                  className="rounded-lg p-1.5 text-ink-muted hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  aria-label={`Delete ${addr.label}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              addAddressMutation.mutate();
            }}
            className="mt-5 space-y-3 border-t border-border-soft pt-4"
          >
            <p className="text-sm font-bold text-ink">Add New Address</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Label">
                <Input required value={addrLabel} onChange={(e) => setAddrLabel(e.target.value)} placeholder="Home / Shop" />
              </Field>
              <Field label="Pincode">
                <Input required pattern="\d{6}" maxLength={6} value={addrPincode} onChange={(e) => setAddrPincode(e.target.value)} />
              </Field>
            </div>
            <Field label="Street Address">
              <Input required value={addrLine1} onChange={(e) => setAddrLine1(e.target.value)} placeholder="12, 2nd Cross Street" />
            </Field>
            <Field label="Locality">
              <Input required value={addrLocality} onChange={(e) => setAddrLocality(e.target.value)} placeholder="Adyar / Koyambedu / Velachery" />
            </Field>
            <Button type="submit" size="sm" isLoading={addAddressMutation.isPending}>
              Add Address
            </Button>
          </form>
        </Card>
      </div>
    </DashboardLayout>
  );
}
