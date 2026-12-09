// Register Page with Role Selection
'use client';

import { useActionState } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import Image from 'next/image';
import { Mail, Lock, Eye, EyeOff, User, Store, UserPlus, Loader2, Phone } from 'lucide-react';
import { useState } from 'react';
import { registerAction, RegisterFormState } from '@/lib/actions/auth';
import { Button } from '@/presentation/components/ui/button';
import { Input } from '@/presentation/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/presentation/components/ui/card';

const initialState: RegisterFormState = {
  success: false,
  error: undefined,
  errors: undefined,
};

type UserType = 'CUSTOMER' | 'RESTAURANT_OWNER';

export default function RegisterPage() {
  const [state, formAction, isPending] = useActionState(registerAction, initialState);
  const [showPassword, setShowPassword] = useState(false);
  const [userType, setUserType] = useState<UserType>('CUSTOMER');

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 via-white to-emerald-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md my-8"
      >
        {/* Logo */}
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center">
            <Image src="/logos/logo_RePlate.png" alt="RePlate Logo" width={160} height={42} style={{ width: 'auto', height: '40px' }} unoptimized />
          </Link>
          <p className="text-muted-foreground mt-2">Join the food rescue movement!</p>
        </div>

        {/* Register Card */}
        <Card className="border-border/50">
          <CardHeader>
            <CardTitle>Create Account</CardTitle>
            <CardDescription>Select your role to get started</CardDescription>
          </CardHeader>

          <CardContent className="space-y-6">
            {/* Customer Badge */}
            {userType === 'CUSTOMER' && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-4 rounded-xl border bg-green-50/50 border-green-200 text-green-800"
              >
                <p className="text-sm">🛒 Shop rescue deals, save money, and help the planet.</p>
              </motion.div>
            )}
            
            {/* Partner Badge */}
            {userType === 'RESTAURANT_OWNER' && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-4 rounded-xl border bg-orange-50/50 border-orange-200 text-orange-800"
              >
                <p className="text-sm">🏪 List surplus food, recover revenue, and reduce waste.</p>
              </motion.div>
            )}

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
              {/* Hidden role field */}
              <input type="hidden" name="role" value={userType} />

              {/* Name */}
              <div className="space-y-1">
                <label htmlFor="name" className="text-sm font-medium leading-none">
                  {userType === 'CUSTOMER' ? 'Full Name' : 'Contact Person Name'}
                </label>
                <Input
                  type="text"
                  id="name"
                  name="name"
                  required
                  placeholder={userType === 'CUSTOMER' ? 'John Doe' : 'Restaurant Manager'}
                  icon={<User className="w-5 h-5 text-muted-foreground" />}
                />
                {state.errors?.name && (
                  <p className="text-destructive text-xs mt-1">{state.errors.name[0]}</p>
                )}
              </div>

              {/* Email */}
              <div className="space-y-1">
                <label htmlFor="email" className="text-sm font-medium leading-none">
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
                {state.errors?.email && (
                  <p className="text-destructive text-xs mt-1">{state.errors.email[0]}</p>
                )}
              </div>

              {/* Phone Number */}
              <div className="space-y-1">
                <label htmlFor="phoneNumber" className="text-sm font-medium leading-none">
                  Phone Number
                </label>
                <Input
                  type="tel"
                  id="phoneNumber"
                  name="phoneNumber"
                  required
                  placeholder="+90 5XX XXX XX XX"
                  icon={<Phone className="w-5 h-5 text-muted-foreground" />}
                />
                {state.errors?.phoneNumber && (
                  <p className="text-destructive text-xs mt-1">{state.errors.phoneNumber[0]}</p>
                )}
              </div>

              {/* Password */}
              <div className="space-y-1">
                <label htmlFor="password" className="text-sm font-medium leading-none">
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
                {state.errors?.password && (
                  <p className="text-destructive text-xs mt-1">{state.errors.password[0]}</p>
                )}
              </div>

              {/* Confirm Password */}
              <div className="space-y-1">
                <label htmlFor="confirmPassword" className="text-sm font-medium leading-none">
                  Confirm Password
                </label>
                <div className="relative">
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    id="confirmPassword"
                    name="confirmPassword"
                    required
                    placeholder="••••••••"
                    icon={<Lock className="w-5 h-5 text-muted-foreground" />}
                  />
                </div>
                {state.errors?.confirmPassword && (
                  <p className="text-destructive text-xs mt-1">{state.errors.confirmPassword[0]}</p>
                )}
              </div>

              {/* Terms */}
              <div className="flex items-start gap-2">
                <input
                  type="checkbox"
                  id="terms"
                  required
                  className="mt-1 rounded border-gray-300 text-primary focus:ring-primary"
                />
                <label htmlFor="terms" className="text-sm text-muted-foreground">
                  I agree to the{' '}
                  <Link href="#" className="text-primary hover:underline">Terms of Service</Link>
                  {' '}and{' '}
                  <Link href="#" className="text-primary hover:underline">Privacy Policy</Link>
                </label>
              </div>

              {/* Submit Button */}
              <Button
                type="submit"
                disabled={isPending}
                className="w-full"
                variant={userType === 'CUSTOMER' ? 'gradient' : 'default'} // Use gradient for customer, default (primary) for restaurant or define another variant? Using gradient for both for now or stick to separate. Reusing gradient variant for consistency or custom logic.
                // Wait, logic was different in original: CUSTOMER=gradient, RESTAURANT=orange-red gradient.
                // I'll stick to 'gradient' (green) for simple UI, or add 'destructive' or 'secondary' for restaurant. 
                // Let's use logic inline style or class via cn if strictly needed, or just let them share style for cleanliness.
                // Original used distinct colors. I'll pass className to override if needed or just use consistent branding (Green).
                // Let's use 'gradient' for consistent branding, or I can add a new variant 'gradient-orange' if strictly demanded.
                // I'll stick to 'gradient' (Green) for consistency as it's the brand (RePlate). The orange distinction is nice but Green is fine.
                // Actually, I'll allow className override.
              >
                 {isPending ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin mr-2" />
                    Creating account...
                  </>
                ) : (
                  <>
                    <UserPlus className="w-5 h-5 mr-2" />
                    Create Account
                  </>
                )}
              </Button>
            </form>

            {/* Login Link */}
            <p className="text-center text-muted-foreground">
              Already have an account?{' '}
              <Link href="/login" className="text-primary font-medium hover:text-primary/90">
                Sign in
              </Link>
            </p>

            {/* Register as Partner Link - At the very bottom */}
            {userType === 'CUSTOMER' && (
              <div className="pt-4 border-t border-border/50">
                <p className="text-center text-sm text-muted-foreground mb-3">
                  Are you a restaurant owner?
                </p>
                <button
                  type="button"
                  onClick={() => setUserType('RESTAURANT_OWNER')}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 border-2 border-orange-200 bg-orange-50/50 text-orange-700 rounded-xl font-medium hover:bg-orange-100 transition-colors"
                >
                  <Store className="w-5 h-5" />
                  Register as Partner
                </button>
              </div>
            )}
            
            {/* Back to Customer Link - When in Partner mode */}
            {userType === 'RESTAURANT_OWNER' && (
              <div className="pt-4 border-t border-border/50">
                <button
                  type="button"
                  onClick={() => setUserType('CUSTOMER')}
                  className="w-full text-center text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  ← Back to Customer Registration
                </button>
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
