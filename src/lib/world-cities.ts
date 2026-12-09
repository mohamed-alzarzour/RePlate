// Curated global city directory for Super Admin jurisdiction assignment
// Super Admins can choose from any of these world cities OR type any custom city worldwide.

export interface WorldCityRegion {
  id: string;
  label: string;
  cities: string[];
}

export const WORLD_CITY_REGIONS: WorldCityRegion[] = [
  {
    id: 'turkey',
    label: 'Turkey',
    cities: [
      'Karabük',
      'Safranbolu',
      'Bolu',
      'Kastamonu',
      'Istanbul',
      'Ankara',
      'Izmir',
      'Bursa',
      'Antalya',
      'Gaziantep',
      'Konya',
      'Adana',
      'Trabzon',
      'Eskişehir',
    ],
  },
  {
    id: 'europe',
    label: 'Europe',
    cities: [
      'London',
      'Paris',
      'Berlin',
      'Madrid',
      'Barcelona',
      'Rome',
      'Milan',
      'Amsterdam',
      'Vienna',
      'Munich',
      'Zurich',
      'Stockholm',
      'Athens',
      'Warsaw',
      'Dublin',
    ],
  },
  {
    id: 'mena',
    label: 'Middle East & Africa',
    cities: [
      'Dubai',
      'Abu Dhabi',
      'Riyadh',
      'Jeddah',
      'Doha',
      'Kuwait City',
      'Amman',
      'Cairo',
      'Beirut',
      'Casablanca',
      'Tunis',
      'Cape Town',
      'Nairobi',
      'Lagos',
    ],
  },
  {
    id: 'americas',
    label: 'Americas',
    cities: [
      'New York',
      'Los Angeles',
      'Chicago',
      'San Francisco',
      'Miami',
      'Toronto',
      'Vancouver',
      'Montreal',
      'Mexico City',
      'São Paulo',
      'Buenos Aires',
      'Bogotá',
    ],
  },
  {
    id: 'apac',
    label: 'Asia-Pacific',
    cities: [
      'Tokyo',
      'Osaka',
      'Seoul',
      'Singapore',
      'Kuala Lumpur',
      'Bangkok',
      'Jakarta',
      'Hong Kong',
      'Mumbai',
      'Bengaluru',
      'Sydney',
      'Melbourne',
      'Auckland',
    ],
  },
];

export const ALL_PRESET_WORLD_CITIES: string[] = Array.from(
  new Set(WORLD_CITY_REGIONS.flatMap((r) => r.cities))
);

export const ADMIN_DEPARTMENTS = [
  'Global Executive',
  'Regional Operations',
  'Partner Onboarding',
  'Customer Trust & Safety',
  'Support & Escalations',
  'Marketing & Growth',
  'Finance & Compliance',
] as const;

/**
 * Deduplicate and sanitize an arbitrary list of world city names while preserving order.
 */
export function normalizeJurisdictionCities(cities: string[]): string[] {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of cities) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLocaleLowerCase('tr-TR');
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(trimmed);
  }
  return clean;
}

/**
 * Extract first name cleanly given full `name` and optional `surname`.
 */
export function splitFullName(name: string, surname?: string | null): {
  firstName: string;
  lastName: string;
} {
  const trimmedName = (name || '').trim();
  const trimmedSurname = (surname || '').trim();
  if (trimmedSurname) {
    const lowerName = trimmedName.toLocaleLowerCase('tr-TR');
    const suffix = ` ${trimmedSurname.toLocaleLowerCase('tr-TR')}`;
    if (lowerName.endsWith(suffix)) {
      return {
        firstName: trimmedName.slice(0, trimmedName.length - suffix.length).trim(),
        lastName: trimmedSurname,
      };
    }
    return { firstName: trimmedName, lastName: trimmedSurname };
  }
  const parts = trimmedName.split(/\s+/);
  if (parts.length <= 1) return { firstName: trimmedName, lastName: '' };
  return {
    firstName: parts.slice(0, -1).join(' '),
    lastName: parts[parts.length - 1],
  };
}
