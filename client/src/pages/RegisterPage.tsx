import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ShoppingBasket, Sprout, Store } from 'lucide-react';
import { CHENNAI_DEFAULT_CENTER, type RegisterInput } from '@farm2near/shared';
import { ApiClientError } from '../api/client';
import { roleHomePath, useAuth } from '../context/AuthContext';
import { Button, Card, Field, Input } from '../components/ui/Primitives';
import { cn } from '../lib/utils';

type PublicRole = 'FARMER' | 'WHOLESALER' | 'CONSUMER';

const ROLE_OPTIONS: { role: PublicRole; title: string; desc: string; icon: React.ReactNode }[] = [
  { role: 'CONSUMER', title: 'Consumer', desc: 'Buy fresh produce directly', icon: <ShoppingBasket className="h-5 w-5" /> },
  { role: 'FARMER', title: 'Farmer', desc: 'List & sell your harvest', icon: <Sprout className="h-5 w-5" /> },
  { role: 'WHOLESALER', title: 'Wholesaler', desc: 'Bulk buy & negotiate', icon: <Store className="h-5 w-5" /> },
];

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialRole = searchParams.get('role');
  const defaultRole: PublicRole =
    initialRole === 'FARMER' || initialRole === 'WHOLESALER' || initialRole === 'CONSUMER'
      ? initialRole
      : 'CONSUMER';

  const [role, setRole] = useState<PublicRole>(defaultRole);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [farmName, setFarmName] = useState('');
  const [farmNameTa, setFarmNameTa] = useState('');
  const [locality, setLocality] = useState('');
  const [district, setDistrict] = useState('Chennai');
  const [pincode, setPincode] = useState('600001');
  const [businessName, setBusinessName] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const payload: RegisterInput = {
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        phone: phone.trim() || undefined,
        role,
        preferredLanguage: 'EN',
        ...(role === 'FARMER'
          ? {
              farmName: farmName.trim(),
              farmNameTa: farmNameTa.trim() || undefined,
              locality: locality.trim(),
              district: district.trim(),
              pincode: pincode.trim(),
              farmLat: CHENNAI_DEFAULT_CENTER.lat,
              farmLng: CHENNAI_DEFAULT_CENTER.lng,
            }
          : {}),
        ...(role === 'WHOLESALER'
          ? {
              businessName: businessName.trim(),
              businessType: 'WHOLESALER',
              gstNumber: gstNumber.trim() || undefined,
            }
          : {}),
      };
      const user = await register(payload);
      navigate(roleHomePath(user.role), { replace: true });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Registration failed. Please check your details.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-cream px-4 py-10">
      <Link to="/" className="mb-6 flex items-center gap-2.5">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-farm-green text-white shadow-sm">
          <Sprout className="h-6 w-6" />
        </div>
        <div>
          <p className="text-xl font-extrabold text-farm-green-dark">FARM2NEAR</p>
          <p className="text-xs text-ink-muted">Fresh From Nearby Farms. Directly To You.</p>
        </div>
      </Link>

      <Card className="w-full max-w-xl p-6 sm:p-8">
        <h1 className="text-2xl font-extrabold text-ink">Create your account</h1>
        <p className="mt-1 text-sm text-ink-muted">Choose how you want to use FARM2NEAR.</p>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {ROLE_OPTIONS.map((opt) => (
            <button
              key={opt.role}
              type="button"
              onClick={() => setRole(opt.role)}
              className={cn(
                'flex flex-col items-start gap-1.5 rounded-2xl border p-3.5 text-left transition-all cursor-pointer',
                role === opt.role
                  ? 'border-farm-green bg-farm-green-light text-farm-green-dark shadow-sm'
                  : 'border-border-soft bg-surface text-ink hover:bg-cream',
              )}
            >
              {opt.icon}
              <span className="text-sm font-bold">{opt.title}</span>
              <span className="text-xs text-ink-muted">{opt.desc}</span>
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full Name">
              <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your name" />
            </Field>
            <Field label="Phone (optional)">
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98400 00000" />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Email address">
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </Field>
            <Field label="Password" hint="Min 8 chars, include letter & number">
              <Input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="StrongPass1" />
            </Field>
          </div>

          {role === 'FARMER' && (
            <div className="space-y-4 rounded-2xl border border-farm-green/20 bg-farm-green-light/40 p-4">
              <p className="text-sm font-bold text-farm-green-dark">Farm Details</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Farm Name">
                  <Input required value={farmName} onChange={(e) => setFarmName(e.target.value)} placeholder="Kaveri Green Acres" />
                </Field>
                <Field label="Farm Name (Tamil, optional)">
                  <Input value={farmNameTa} onChange={(e) => setFarmNameTa(e.target.value)} placeholder="காவிரி பசுமைப் பண்ணை" />
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Locality">
                  <Input required value={locality} onChange={(e) => setLocality(e.target.value)} placeholder="Tiruvallur" />
                </Field>
                <Field label="District">
                  <Input required value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="Chennai" />
                </Field>
                <Field label="Pincode">
                  <Input required pattern="\d{6}" maxLength={6} value={pincode} onChange={(e) => setPincode(e.target.value)} placeholder="602003" />
                </Field>
              </div>
              <p className="text-xs text-ink-muted">
                You can refine your exact farm map pin and submit verification documents right after registration.
              </p>
            </div>
          )}

          {role === 'WHOLESALER' && (
            <div className="space-y-4 rounded-2xl border border-accent/40 bg-accent-soft/40 p-4">
              <p className="text-sm font-bold text-accent-deep">Business Details</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Business / Shop Name">
                  <Input required value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="Koyambedu Fresh Traders" />
                </Field>
                <Field label="GST Number (optional)">
                  <Input value={gstNumber} onChange={(e) => setGstNumber(e.target.value)} placeholder="33AABCK..." />
                </Field>
              </div>
            </div>
          )}

          <Button type="submit" className="w-full" size="lg" isLoading={submitting}>
            Create {ROLE_OPTIONS.find((r) => r.role === role)?.title} Account
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-ink-muted">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-farm-green-dark hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
