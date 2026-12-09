import { describe, it, expect } from 'vitest';
import {
  resolveAdminTier,
  getVisibleLogAdminIds,
  canViewAdminLogs,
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
});
