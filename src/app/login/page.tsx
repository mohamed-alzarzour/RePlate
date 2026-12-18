// Login Page with callbackUrl preservation
'use client';

import { Suspense, useActionState, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import Link from 'next/link';
import Image from 'next/image';
import { Mail, Lock, Eye, EyeOff, LogIn, Loader2, ShieldAlert, CheckCircle2, AlertTriangle } from 'lucide-react';
import { loginAction, type LoginFormState } from '@/lib/actions/auth';
import { Button } from '@/presentation/components/ui/button';
import { Input } from '@/presentation/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/presentation/components/ui/card';
import { FloatingDemoAccounts } from '@/presentation/components/features/auth/FloatingDemoAccounts';

const initialState: LoginFormState = {
  success: false,
  error: undefined,
};

function sanitizeCallbackUrl(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) {
    return '';
  }
  return raw;
}

function LoginFormContent() {
  const searchParams = useSearchParams();
  const callbackUrl = sanitizeCallbackUrl(searchParams.get('callbackUrl'));
  const verifiedParam = searchParams.get('verified');
  const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@replate.com';

  const [state, formAction, isPending] = useActionState(loginAction, initialState);
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const formRef = useRef<HTMLFormElement>(null);

  /**
   * Handles 1-click demo login triggered by the FloatingDemoAccounts corner widget.
   * See: src/presentation/components/features/auth/FloatingDemoAccounts.tsx -> FloatingDemoAccounts()
   */
  const handleDemoQuickLogin = (demoEmail: string, demoPassword: string) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    requestAnimationFrame(() => {
      formRef.current?.requestSubmit();
    });
  };

  return (
    <>
    <Card className="border-border/50">
      <CardHeader>
        <CardTitle>Sign In</CardTitle>
      </CardHeader>

      <CardContent className="space-y-6">
        {(verifiedParam === 'true' || verifiedParam === 'success') && (
          <div className="p-4 bg-green-50 border border-green-200 text-green-800 rounded-xl text-sm flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
            <span>Your email has been verified. You can now sign in.</span>
          </div>
        )}

        {verifiedParam === 'email_changed' && (
          <div className="p-4 bg-green-50 border border-green-200 text-green-800 rounded-xl text-sm flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
            <span>Your new email address has been verified and activated. Please sign in with your new email.</span>
          </div>
        )}

        {(verifiedParam === 'expired' || verifiedParam === 'invalid' || verifiedParam === 'error') && (
          <div className="p-4 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-sm flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <span>
              That verification link is invalid or has expired. Sign in below to request a new verification email from your profile.
            </span>
          </div>
        )}

        {state.error && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className={
              state.suspended
                ? 'p-4 bg-amber-50 border border-amber-300 text-amber-900 rounded-xl text-sm space-y-2'
                : 'p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm'
            }
          >
            {state.suspended ? (
              <>
                <div className="flex items-center gap-2 font-semibold text-amber-900">
                  <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0" />
                  Account Suspended
                </div>
                <p className="text-amber-800">{state.error}</p>
                <a
                  href={`mailto:${supportEmail}?subject=${encodeURIComponent('RePlate Account Suspension Appeal')}`}
                  className="inline-flex items-center gap-1.5 font-semibold text-amber-900 underline hover:text-amber-700"
                >
                  <Mail className="w-4 h-4" />
                  Contact Support ({supportEmail})
                </a>
              </>
            ) : (
              state.error
            )}
          </motion.div>
        )}

        <form ref={formRef} action={formAction} className="space-y-5">
          {callbackUrl && <input type="hidden" name="callbackUrl" value={callbackUrl} />}

          {/* Email */}
          <div className="space-y-1">
            <label
              htmlFor="email"
              className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
            >
              Email Address
            </label>
            <Input
              type="email"
              id="email"
              name="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              icon={<Mail className="w-5 h-5 text-muted-foreground" />}
            />
          </div>

          {/* Password */}
          <div className="space-y-1">
            <label
              htmlFor="password"
              className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
            >
              Password
            </label>
            <div className="relative">
              <Input
                type={showPassword ? 'text' : 'password'}
                id="password"
                name="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                icon={<Lock className="w-5 h-5 text-muted-foreground" />}
                className="pr-12"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Forgot Password */}
          <div className="flex justify-end">
            <Link
              href="/forgot-password"
              className="text-sm text-primary hover:text-primary/90 font-medium"
            >
              Forgot password?
            </Link>
          </div>

          {/* Submit Button */}
          <Button
            type="submit"
            disabled={isPending}
            className="w-full"
            variant="gradient"
            size="lg"
          >
            {isPending ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin mr-2" />
                Signing in...
              </>
            ) : (
              <>
                <LogIn className="w-5 h-5 mr-2" />
                Sign In
              </>
            )}
          </Button>
        </form>

        {/* Register Link */}
        <p className="text-center text-muted-foreground text-sm">
          Don&apos;t have an account?{' '}
          <Link href="/register" className="text-primary font-medium hover:text-primary/90">
            Create one
          </Link>
        </p>
      </CardContent>
    </Card>

    {/*
      Floating Demo Accounts Corner Widget
      Responsible component: FloatingDemoAccounts()
      File: src/presentation/components/features/auth/FloatingDemoAccounts.tsx
      Remove this line (or set NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS="false") to disable in production.
    */}
    <FloatingDemoAccounts onQuickLogin={handleDemoQuickLogin} isSigningIn={isPending} />
    </>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 via-white to-emerald-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center">
            <Image
              src="/logos/logo_RePlate.png"
              alt="RePlate Logo"
              width={160}
              height={42}
              style={{ width: 'auto', height: '40px' }}
              unoptimized
            />
          </Link>
          <p className="text-muted-foreground mt-2">Welcome back! Sign in to continue.</p>
        </div>

        <Suspense
          fallback={
            <Card className="border-border/50 p-12 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-green-600" />
            </Card>
          }
        >
          <LoginFormContent />
        </Suspense>
      </motion.div>
    </div>
  );
}
