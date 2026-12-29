import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Sparkles, ShieldCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { Button, Card, Input } from '../../components/ui/Primitives';

function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen bg-[#F6F8FA] dark:bg-[#0B1117]">
      {/* Brand Left Panel */}
      <div className="hidden lg:flex lg:w-[46%] flex-col justify-between bg-[#065F46] p-12 text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 17l5.5-5.5 3.5 3 7-8" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.5 6.5H20V11" />
            </svg>
          </div>
          <span className="text-xl font-bold tracking-tight">ProfitSathi</span>
        </div>

        <div className="max-w-md space-y-6">
          <h1 className="text-3xl font-bold leading-tight">
            Know your real profit on every product you sell in Nepal.
          </h1>
          <p className="text-sm leading-relaxed text-emerald-100">
            Stop guessing margins. ProfitSathi accounts for transport, packaging, shop rent,
            electricity, and discounts — so you always set smart, profitable prices.
          </p>
          <div className="space-y-3 text-sm text-emerald-50">
            {[
              'Real-time Profit Calculator with hidden cost reality check',
              'Smart Pricing Assistant with Rs. 5 / Rs. 10 rounding',
              'Weighted-average inventory & locked historical COGS',
              'Reconciled Profit & Loss report in NPR (Rs.)',
            ].map((item) => (
              <div key={item} className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="text-xs text-emerald-200/80">
          Built for grocery stores, retail shops, pharmacies, clothing &amp; online sellers across Nepal.
        </p>
      </div>

      {/* Form Right Panel */}
      <div className="flex flex-1 flex-col items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center gap-2 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#087F5B] text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <span className="text-lg font-bold">ProfitSathi</span>
          </div>
          <Card padding="lg">
            <h2 className="text-xl font-bold text-[#182230] dark:text-white">{title}</h2>
            <p className="mt-1 text-xs text-[#667085] dark:text-slate-400">{subtitle}</p>
            <div className="mt-6">{children}</div>
          </Card>
        </div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { login, exploreDemoBusiness, isSupabaseReady } = useApp();
  const navigate = useNavigate();
  const toast = useToast();

  const [email, setEmail] = useState('owner@kathmandumart.com.np');
  const [password, setPassword] = useState('demo1234');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const res = await login(email, password);
    setLoading(false);
    if (!res.ok) {
      toast.error('Sign in failed', res.message);
      return;
    }
    toast.success('Welcome back to ProfitSathi');
    navigate('/');
  };

  return (
    <AuthShell
      title="Sign in to ProfitSathi"
      subtitle="Access your store profitability dashboard, pricing tools, and financial reports"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input label="Email Address" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input label="Password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1 text-[#667085]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#087F5B]" />
            {isSupabaseReady ? 'Supabase Auth Active' : 'Local Demo Mode Active'}
          </span>
          <Link to="/forgot-password" className="font-medium text-[#087F5B] hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" className="w-full" disabled={loading} rightIcon={<ArrowRight className="h-4 w-4" />}>
          {loading ? 'Signing in...' : 'Sign In'}
        </Button>
      </form>

      <div className="my-4 flex items-center gap-3 text-xs text-[#667085]">
        <span className="h-px flex-1 bg-[#E4E7EC] dark:bg-slate-800" />
        <span>OR</span>
        <span className="h-px flex-1 bg-[#E4E7EC] dark:bg-slate-800" />
      </div>

      <Button
        variant="secondary"
        className="w-full"
        leftIcon={<Sparkles className="h-4 w-4" />}
        onClick={() => {
          exploreDemoBusiness();
          toast.success('Exploring Kathmandu Mart Demo', 'Loaded 24 Nepali retail products & 6 months of transactions.');
          navigate('/');
        }}
      >
        Explore Demo Business (Kathmandu Mart)
      </Button>

      <p className="mt-5 text-center text-xs text-[#667085]">
        New to ProfitSathi?{' '}
        <Link to="/signup" className="font-semibold text-[#087F5B] hover:underline">
          Create a free shop account
        </Link>
      </p>
    </AuthShell>
  );
}

export function SignupPage() {
  const { signup, exploreDemoBusiness } = useApp();
  const navigate = useNavigate();
  const toast = useToast();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    setLoading(true);
    const res = await signup(fullName.trim(), email.trim(), password);
    setLoading(false);
    if (!res.ok) {
      toast.error('Registration failed', res.message);
      return;
    }
    toast.success('Account created!', 'Let’s set up your shop in 2 minutes.');
    navigate('/onboarding');
  };

  return (
    <AuthShell
      title="Create your ProfitSathi account"
      subtitle="Start tracking true product profit in minutes — no accounting degree needed"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input label="Owner Full Name" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g., Sita Shrestha" />
        <Input label="Email Address" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="shop@example.com" />
        <Input label="Password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" />
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? 'Creating account...' : 'Create Account & Start Setup'}
        </Button>
      </form>

      <Button
        variant="outline"
        className="mt-3 w-full"
        leftIcon={<Sparkles className="h-4 w-4 text-[#087F5B]" />}
        onClick={() => {
          exploreDemoBusiness();
          navigate('/');
        }}
      >
        Explore Demo Business First
      </Button>

      <p className="mt-5 text-center text-xs text-[#667085]">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-[#087F5B] hover:underline">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const navigate = useNavigate();

  return (
    <AuthShell
      title="Forgot your password?"
      subtitle="Enter your shop email address and we’ll send you a reset link"
    >
      {sent ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E7F5EF] text-[#087F5B]">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <p className="text-sm text-[#475467] dark:text-slate-300">
            Reset instructions prepared for <strong>{email}</strong>.
          </p>
          <Button className="w-full" onClick={() => navigate('/reset-password')}>
            Continue to Reset Password
          </Button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSent(true);
          }}
          className="space-y-4"
        >
          <Input label="Email Address" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" className="w-full">Send Reset Link</Button>
          <p className="text-center text-xs">
            <Link to="/login" className="text-[#087F5B] hover:underline">Back to Sign In</Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const toast = useToast();
  const navigate = useNavigate();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6 || password !== confirm) {
      toast.error('Passwords must match and be at least 6 characters');
      return;
    }
    toast.success('Password updated', 'You can now sign in with your new password.');
    navigate('/login');
  };

  return (
    <AuthShell title="Set a new password" subtitle="Choose a strong password for your business account">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input label="New Password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <Input label="Confirm New Password" type="password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        <Button type="submit" className="w-full">Update Password</Button>
      </form>
    </AuthShell>
  );
}
