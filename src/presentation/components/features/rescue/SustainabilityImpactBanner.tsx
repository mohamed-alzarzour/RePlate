// Live Sustainability Impact Metrics Banner (Platform Hero & Personal Profile)
'use client';

import { useState, useEffect } from 'react';
import { Leaf, Utensils, CloudOff, Wallet, Store } from 'lucide-react';
import type { RescueImpactResponse } from '@/types/rescue';

interface SustainabilityImpactBannerProps {
  variant?: 'hero' | 'personal';
}

export function SustainabilityImpactBanner({
  variant = 'hero',
}: SustainabilityImpactBannerProps) {
  const [impact, setImpact] = useState<RescueImpactResponse | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/rescue/impact')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: RescueImpactResponse | null) => {
        if (active && data?.success) {
          setImpact(data);
        }
      })
      .catch(() => {
        // Non-critical visual stats
      });
    return () => {
      active = false;
    };
  }, []);

  if (variant === 'personal') {
    const personal = impact?.personal;
    if (!personal) return null;

    return (
      <div className="bg-gradient-to-r from-emerald-50 via-green-50 to-teal-50 border border-emerald-200 rounded-2xl p-4 mb-6">
        <div className="flex items-center gap-2 mb-3">
          <Leaf className="w-5 h-5 text-emerald-600" />
          <h3 className="font-bold text-emerald-950 text-sm">
            Your Nightly Rescue Sustainability Impact
          </h3>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white/90 rounded-xl p-3 border border-emerald-100">
            <p className="text-xs text-gray-500">Meals Rescued</p>
            <p className="text-xl font-extrabold text-emerald-700">{personal.mealsRescued}</p>
          </div>
          <div className="bg-white/90 rounded-xl p-3 border border-emerald-100">
            <p className="text-xs text-gray-500">Food Waste Saved</p>
            <p className="text-xl font-extrabold text-emerald-700">
              {personal.kgFoodSaved.toFixed(1)} kg
            </p>
          </div>
          <div className="bg-white/90 rounded-xl p-3 border border-emerald-100">
            <p className="text-xs text-gray-500">CO₂ Prevented</p>
            <p className="text-xl font-extrabold text-teal-700">
              {personal.kgCo2Saved.toFixed(1)} kg
            </p>
          </div>
          <div className="bg-white/90 rounded-xl p-3 border border-emerald-100">
            <p className="text-xs text-gray-500">Money Saved</p>
            <p className="text-xl font-extrabold text-green-700">
              ₺{personal.trySaved.toFixed(0)}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const platform = impact?.platform;
  const stats = [
    {
      label: 'Meals Rescued',
      value: platform ? platform.mealsRescued.toLocaleString() : '—',
      icon: <Utensils className="w-4 h-4 text-green-200" />,
    },
    {
      label: 'Food Saved',
      value: platform ? `${platform.kgFoodSaved.toFixed(1)} kg` : '—',
      icon: <Leaf className="w-4 h-4 text-green-200" />,
    },
    {
      label: 'CO₂ Avoided',
      value: platform ? `${platform.kgCo2Saved.toFixed(1)} kg` : '—',
      icon: <CloudOff className="w-4 h-4 text-green-200" />,
    },
    {
      label: 'Saved by Diners',
      value: platform ? `₺${platform.trySaved.toFixed(0)}` : '—',
      icon: <Wallet className="w-4 h-4 text-green-200" />,
    },
    {
      label: 'Rescue Partners',
      value: platform ? String(platform.participatingRestaurants) : '—',
      icon: <Store className="w-4 h-4 text-green-200" />,
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-6">
      {stats.map((stat) => (
        <div
          key={stat.label}
          className="bg-white/15 backdrop-blur-md border border-white/20 rounded-xl px-4 py-3"
        >
          <div className="flex items-center gap-1.5 text-xs text-green-100 mb-1">
            {stat.icon}
            <span>{stat.label}</span>
          </div>
          <p className="text-xl font-extrabold text-white">{stat.value}</p>
        </div>
      ))}
    </div>
  );
}
