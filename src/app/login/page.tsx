// Login Page
'use client';

import { useActionState } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import Image from 'next/image';
import { Mail, Lock, Eye, EyeOff, LogIn, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { loginAction, LoginFormState } from '@/lib/actions/auth';
import { Button } from '@/presentation/components/ui/button';
import { Input } from '@/presentation/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/presentation/components/ui/card';

const initialState: LoginFormState = {
  success: false,
  error: undefined,
};

export default function LoginPage() {
  const [state, formAction, isPending] = useActionState(loginAction, initialState);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 via-white to-emerald-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        {/* Logo */}
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center">
            <Image src="/logos/logo_RePlate.png" alt="RePlate Logo" width={160} height={42} className="h-10 w-auto" unoptimized />
          </Link>
          <p className="text-muted-foreground mt-2">Welcome back! Sign in to continue.</p>
        </div>

        {/* Login Card */}
        <Card className="border-border/50">
          <CardHeader>
            <CardTitle>Sign In</CardTitle>
          </CardHeader>

          <CardContent className="space-y-6">
            {/* Error Message */}
            {state.error && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm"
              >
                {state.error}
              </motion.div>
            )}

            <form action={formAction} className="space-y-5">
              {/* Email */}
              <div className="space-y-1">
                <label htmlFor="email" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                  Email Address
                </label>
                <Input
                  type="email"
                  id="email"
                  name="email"
                  required
                  placeholder="you@example.com"
                  icon={<Mail className="w-5 h-5 text-muted-foreground" />}
                />
              </div>

              {/* Password */}
              <div className="space-y-1">
                <label htmlFor="password" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                  Password
                </label>
                <div className="relative">
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    id="password"
                    name="password"
                    required
                    placeholder="••••••••"
                    icon={<Lock className="w-5 h-5 text-muted-foreground" />}
                    className="pr-12"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              {/* Forgot Password */}
              <div className="flex justify-end">
                <Link href="/forgot-password" className="text-sm text-primary hover:text-primary/90 font-medium">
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

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-border" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-background px-2 text-muted-foreground">or</span>
              </div>
            </div>

            {/* Demo Accounts */}
            <div className="bg-muted/50 rounded-xl p-4 space-y-2">
              <p className="text-xs text-muted-foreground font-medium mb-2">Demo Accounts (password: "password")</p>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="bg-background border border-border rounded-lg p-2 text-center">
                  <p className="font-medium text-foreground">Customer</p>
                  <p className="text-muted-foreground truncate">customer@example.com</p>
                </div>
                <div className="bg-background border border-border rounded-lg p-2 text-center">
                  <p className="font-medium text-foreground">Restaurant</p>
                  <p className="text-muted-foreground truncate">restaurant@example.com</p>
                </div>
                <div className="bg-background border border-border rounded-lg p-2 text-center">
                  <p className="font-medium text-foreground">Admin</p>
                  <p className="text-muted-foreground truncate">admin@replate.com</p>
                </div>
              </div>
            </div>

            {/* Register Link */}
            <p className="text-center text-muted-foreground">
              Don&apos;t have an account?{' '}
              <Link href="/register" className="text-primary font-medium hover:text-primary/90">
                Create one
              </Link>
            </p>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
