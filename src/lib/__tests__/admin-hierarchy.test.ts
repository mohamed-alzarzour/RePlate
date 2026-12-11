import { describe, it, expect } from 'vitest';
import {
  MAX_CITY_ADMIN_CITIES,
  resolveAdminTier,
  getVisibleLogAdminIds,
  canViewAdminLogs,
  getEffectiveAdminCities,
  getEligibleSupportRecipients,
  canAdminTargetRecipient,
  type AdminHierarchyNode,
} from '@/lib/admin-hierarchy';

const superAdmin: AdminHierarchyNode = {
  id: 'adm_super',
  name: 'Mohamed Alzarzour',
  email: 'admin@replate.com',
  adminTier: 'GLOBAL',
  adminScopeRegion: null,
  supervisorId: null,
  adminJurisdiction: [],
  isActive: true,
};

const superAdmin2: AdminHierarchyNode = {
  id: 'adm_super_2',
  name: 'Selim Demir',
  email: 'superadmin2@replate.com',
  adminTier: 'GLOBAL',
  adminScopeRegion: null,
  supervisorId: null,
  adminJurisdiction: [],
  isActive: true,
};

const inactiveSuperAdmin: AdminHierarchyNode = {
  id: 'adm_super_inactive',
  name: 'Inactive Global',
  email: 'inactive@replate.com',
  adminTier: 'GLOBAL',
  adminScopeRegion: null,
  supervisorId: null,
  adminJurisdiction: [],
  isActive: false,
};

const regionTurkey: AdminHierarchyNode = {
  id: 'adm_reg_tr',
  name: 'Kemal Demir',
  email: 'admin.karabuk@replate.com',
  adminTier: 'REGION',
  adminScopeRegion: 'Turkey',
  supervisorId: 'adm_super',
  adminJurisdiction: ['Karabük', 'Bolu'],
};

const regionEurope: AdminHierarchyNode = {
  id: 'adm_reg_eu',
  name: 'Elena Weber',
  email: 'admin.europe@replate.com',
  adminTier: 'REGION',
  adminScopeRegion: 'Europe',
  supervisorId: 'adm_super',
  adminJurisdiction: ['Berlin', 'London'],
};

const cityKarabuk: AdminHierarchyNode = {
  id: 'adm_city_kbk',
  name: 'Elif Aydın',
  email: 'admin.elif@replate.com',
  adminTier: 'CITY',
  adminScopeRegion: 'Turkey',
  supervisorId: 'adm_reg_tr',
  adminJurisdiction: ['Karabük'],
};

const cityKastamonuImplicit: AdminHierarchyNode = {
  id: 'adm_city_kst',
  name: 'Mehmet Arslan',
  email: 'admin.kastamonu@replate.com',
  adminTier: 'CITY',
  adminScopeRegion: null,
  supervisorId: null,
  adminJurisdiction: ['Kastamonu'], // Inside Turkey region in world-cities
};

const cityBerlin: AdminHierarchyNode = {
  id: 'adm_city_ber',
  name: 'Lukas Meyer',
  email: 'admin.berlin@replate.com',
  adminTier: 'CITY',
  adminScopeRegion: 'Europe',
  supervisorId: 'adm_reg_eu',
  adminJurisdiction: ['Berlin'],
};

const allAdmins = [
  superAdmin,
  superAdmin2,
  inactiveSuperAdmin,
  regionTurkey,
  regionEurope,
  cityKarabuk,
  cityKastamonuImplicit,
  cityBerlin,
];

describe('Admin Management Pyramid Hierarchy & Audit Log Scoping', () => {
  it('resolves GLOBAL for empty jurisdiction even if adminTier is missing', () => {
    expect(resolveAdminTier({ adminJurisdiction: [], adminTier: null })).toBe('GLOBAL');
    expect(resolveAdminTier({ adminJurisdiction: ['Karabük'], adminTier: 'REGION' })).toBe('REGION');
    expect(resolveAdminTier({ adminJurisdiction: ['Karabük'], adminTier: null })).toBe('CITY');
  });

  it('allows Super Admin (GLOBAL) to view logs of EVERY admin across all tiers', () => {
    const visible = getVisibleLogAdminIds(superAdmin, allAdmins);
    expect(visible).toBeNull(); // null = unrestricted (all admins)
    for (const target of allAdmins) {
      expect(canViewAdminLogs(superAdmin, target.id, allAdmins)).toBe(true);
    }
  });

  it('allows Region-access Normal Admin to view own logs + subordinate City Admins only (NEVER Super Admin or other regions)', () => {
    const visible = getVisibleLogAdminIds(regionTurkey, allAdmins);
    expect(visible).not.toBeNull();
    expect(visible).toContain('adm_reg_tr'); // self
    expect(visible).toContain('adm_city_kbk'); // explicit supervisor + Karabük in Turkey
    expect(visible).toContain('adm_city_kst'); // Kastamonu belongs to Turkey region

    // Must NOT see Super Admin, Europe Region Admin, or Berlin City Admin
    expect(visible).not.toContain('adm_super');
    expect(visible).not.toContain('adm_reg_eu');
    expect(visible).not.toContain('adm_city_ber');

    expect(canViewAdminLogs(regionTurkey, 'adm_city_kbk', allAdmins)).toBe(true);
    expect(canViewAdminLogs(regionTurkey, 'adm_super', allAdmins)).toBe(false);
    expect(canViewAdminLogs(regionTurkey, 'adm_city_ber', allAdmins)).toBe(false);
  });

  it('restricts City-access Normal Admin strictly to their OWN logs only', () => {
    const visible = getVisibleLogAdminIds(cityKarabuk, allAdmins);
    expect(visible).toEqual(['adm_city_kbk']);

    expect(canViewAdminLogs(cityKarabuk, 'adm_city_kbk', allAdmins)).toBe(true);
    expect(canViewAdminLogs(cityKarabuk, 'adm_city_kst', allAdmins)).toBe(false);
    expect(canViewAdminLogs(cityKarabuk, 'adm_reg_tr', allAdmins)).toBe(false);
    expect(canViewAdminLogs(cityKarabuk, 'adm_super', allAdmins)).toBe(false);
  });

  it('keeps REGION tier as REGION even when 0 direct cities are assigned and enforces MAX_CITY_ADMIN_CITIES = 3', () => {
    expect(MAX_CITY_ADMIN_CITIES).toBe(3);
    expect(
      resolveAdminTier({
        adminTier: 'REGION',
        adminScopeRegion: 'Turkey',
        adminJurisdiction: [],
      })
    ).toBe('REGION');
    expect(
      resolveAdminTier({
        adminTier: 'CITY',
        adminJurisdiction: [],
      })
    ).toBe('CITY');
  });

  it('computes effective cities for CITY, REGION (region vs direct), and GLOBAL accurately', () => {
    // CITY admin: strictly own cities
    expect(getEffectiveAdminCities(cityKarabuk, allAdmins)).toEqual(['Karabük']);

    // REGION admin in direct mode: strictly direct assigned cities
    expect(getEffectiveAdminCities(regionTurkey, allAdmins, 'direct')).toEqual(['Karabük', 'Bolu']);

    // REGION admin in region mode: direct + Turkey preset + subordinate City Admin custom cities
    const customSubCity: AdminHierarchyNode = {
      id: 'adm_city_custom',
      name: 'Custom Town Admin',
      email: 'custom@replate.com',
      adminTier: 'CITY',
      adminScopeRegion: 'Turkey',
      supervisorId: 'adm_reg_tr',
      adminJurisdiction: ['Eflani'],
    };
    const regionCities = getEffectiveAdminCities(regionTurkey, [...allAdmins, customSubCity], 'region');
    expect(regionCities).toContain('Karabük');
    expect(regionCities).toContain('Bolu');
    expect(regionCities).toContain('Istanbul');
    expect(regionCities).toContain('Kastamonu');
    expect(regionCities).toContain('Eflani');
    expect(regionCities).not.toContain('Berlin');

    // Country-only REGION admin with 0 direct cities
    const turkeyOnlyRegion: AdminHierarchyNode = {
      id: 'adm_reg_tr_only',
      name: 'Turkey Oversight',
      email: 'tr-only@replate.com',
      adminTier: 'REGION',
      adminScopeRegion: 'Turkey',
      supervisorId: 'adm_super',
      adminJurisdiction: [],
    };
    expect(getEffectiveAdminCities(turkeyOnlyRegion, allAdmins, 'direct')).toEqual([]);
    expect(getEffectiveAdminCities(turkeyOnlyRegion, allAdmins, 'region')).toContain('Ankara');

    // GLOBAL admin returns []
    expect(getEffectiveAdminCities(superAdmin, allAdmins)).toEqual([]);
  });

  it('computes targeted internal support recipients strictly per pyramid tier and excludes inactive admins', () => {
    // City admin in Turkey -> Turkey Regional Admin + active Super Admins ONLY
    const cityRecipients = getEligibleSupportRecipients(cityKarabuk, allAdmins);
    expect(cityRecipients.regionalAdmins.map((a) => a.id)).toEqual(['adm_reg_tr']);
    expect(cityRecipients.superAdmins.map((a) => a.id).sort()).toEqual(['adm_super', 'adm_super_2']);

    expect(canAdminTargetRecipient(cityKarabuk, regionTurkey, allAdmins)).toBe(true);
    expect(canAdminTargetRecipient(cityKarabuk, superAdmin, allAdmins)).toBe(true);
    expect(canAdminTargetRecipient(cityKarabuk, superAdmin2, allAdmins)).toBe(true);
    expect(canAdminTargetRecipient(cityKarabuk, inactiveSuperAdmin, allAdmins)).toBe(false);
    expect(canAdminTargetRecipient(cityKarabuk, regionEurope, allAdmins)).toBe(false);
    expect(canAdminTargetRecipient(cityKarabuk, cityKastamonuImplicit, allAdmins)).toBe(false);
    expect(canAdminTargetRecipient(cityKarabuk, cityKarabuk, allAdmins)).toBe(false);

    // Region admin -> active Super Admins (upward) AND subordinate City Admins in Turkey (downward), NEVER other regions
    const regionRecipients = getEligibleSupportRecipients(regionTurkey, allAdmins);
    expect(regionRecipients.regionalAdmins).toEqual([]);
    expect(regionRecipients.superAdmins.map((a) => a.id).sort()).toEqual(['adm_super', 'adm_super_2']);
    expect(regionRecipients.cityAdmins.map((a) => a.id).sort()).toEqual(['adm_city_kbk', 'adm_city_kst']);
    expect(canAdminTargetRecipient(regionTurkey, superAdmin2, allAdmins)).toBe(true);
    expect(canAdminTargetRecipient(regionTurkey, cityKarabuk, allAdmins)).toBe(true);
    expect(canAdminTargetRecipient(regionTurkey, cityKastamonuImplicit, allAdmins)).toBe(true);
    expect(canAdminTargetRecipient(regionTurkey, regionEurope, allAdmins)).toBe(false);
    expect(canAdminTargetRecipient(regionTurkey, cityBerlin, allAdmins)).toBe(false);

    // Super admin -> any active Regional Admin, any active City Admin, or peer active Super Admin (never inactive or self)
    const superRecipients = getEligibleSupportRecipients(superAdmin, allAdmins);
    expect(superRecipients.regionalAdmins.map((a) => a.id).sort()).toEqual(['adm_reg_eu', 'adm_reg_tr']);
    expect(superRecipients.cityAdmins.map((a) => a.id).sort()).toEqual([
      'adm_city_ber',
      'adm_city_kbk',
      'adm_city_kst',
    ]);
    expect(superRecipients.superAdmins.map((a) => a.id)).toEqual(['adm_super_2']);
    expect(canAdminTargetRecipient(superAdmin, regionTurkey, allAdmins)).toBe(true);
    expect(canAdminTargetRecipient(superAdmin, cityBerlin, allAdmins)).toBe(true);
    expect(canAdminTargetRecipient(superAdmin, inactiveSuperAdmin, allAdmins)).toBe(false);
  });
});
