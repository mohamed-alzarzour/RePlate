// Global Country -> Cities, Default IANA Timezone & Currency Directory (Client & Server Safe)
// Enables Regional Admins and Pricing Rules for any country worldwide without post-publish code edits.
import { areCitiesMatching, normalizeCityName } from '@/lib/city-match';
import { WORLD_CITY_REGIONS } from '@/lib/world-cities';

export interface WorldCountryProfile {
  name: string;
  aliases: string[];
  regionLabel: string;
  defaultTimezone: string;
  defaultCurrencyCode: string;
  defaultCurrencySymbol: string;
  cities: string[];
}

export const WORLD_COUNTRIES: WorldCountryProfile[] = [
  {
    name: 'Turkey',
    aliases: ['Türkiye', 'Turkiye', 'TR'],
    regionLabel: 'Turkey',
    defaultTimezone: 'Europe/Istanbul',
    defaultCurrencyCode: 'TRY',
    defaultCurrencySymbol: '₺',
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
      'Mersin',
      'Kayseri',
      'Samsun',
      'Muğla',
    ],
  },
  {
    name: 'Germany',
    aliases: ['Deutschland', 'DE'],
    regionLabel: 'Europe',
    defaultTimezone: 'Europe/Berlin',
    defaultCurrencyCode: 'EUR',
    defaultCurrencySymbol: '€',
    cities: [
      'Berlin',
      'Munich',
      'Hamburg',
      'Frankfurt',
      'Cologne',
      'Stuttgart',
      'Düsseldorf',
      'Leipzig',
      'Dortmund',
      'Bremen',
      'Dresden',
      'Hanover',
    ],
  },
  {
    name: 'United Kingdom',
    aliases: ['UK', 'Britain', 'Great Britain', 'England', 'GB'],
    regionLabel: 'Europe',
    defaultTimezone: 'Europe/London',
    defaultCurrencyCode: 'GBP',
    defaultCurrencySymbol: '£',
    cities: [
      'London',
      'Manchester',
      'Birmingham',
      'Edinburgh',
      'Glasgow',
      'Liverpool',
      'Bristol',
      'Leeds',
      'Oxford',
      'Cambridge',
    ],
  },
  {
    name: 'France',
    aliases: ['FR'],
    regionLabel: 'Europe',
    defaultTimezone: 'Europe/Paris',
    defaultCurrencyCode: 'EUR',
    defaultCurrencySymbol: '€',
    cities: [
      'Paris',
      'Lyon',
      'Marseille',
      'Toulouse',
      'Nice',
      'Bordeaux',
      'Lille',
      'Strasbourg',
      'Nantes',
    ],
  },
  {
    name: 'Spain',
    aliases: ['España', 'Espana', 'ES'],
    regionLabel: 'Europe',
    defaultTimezone: 'Europe/Madrid',
    defaultCurrencyCode: 'EUR',
    defaultCurrencySymbol: '€',
    cities: ['Madrid', 'Barcelona', 'Valencia', 'Seville', 'Bilbao', 'Malaga', 'Zaragoza'],
  },
  {
    name: 'Italy',
    aliases: ['Italia', 'IT'],
    regionLabel: 'Europe',
    defaultTimezone: 'Europe/Rome',
    defaultCurrencyCode: 'EUR',
    defaultCurrencySymbol: '€',
    cities: ['Rome', 'Milan', 'Naples', 'Turin', 'Florence', 'Bologna', 'Venice', 'Palermo'],
  },
  {
    name: 'Netherlands',
    aliases: ['Holland', 'NL'],
    regionLabel: 'Europe',
    defaultTimezone: 'Europe/Amsterdam',
    defaultCurrencyCode: 'EUR',
    defaultCurrencySymbol: '€',
    cities: ['Amsterdam', 'Rotterdam', 'The Hague', 'Utrecht', 'Eindhoven', 'Groningen'],
  },
  {
    name: 'Austria',
    aliases: ['Österreich', 'AT'],
    regionLabel: 'Europe',
    defaultTimezone: 'Europe/Vienna',
    defaultCurrencyCode: 'EUR',
    defaultCurrencySymbol: '€',
    cities: ['Vienna', 'Graz', 'Linz', 'Salzburg', 'Innsbruck'],
  },
  {
    name: 'Switzerland',
    aliases: ['Schweiz', 'Suisse', 'CH'],
    regionLabel: 'Europe',
    defaultTimezone: 'Europe/Zurich',
    defaultCurrencyCode: 'CHF',
    defaultCurrencySymbol: 'CHF',
    cities: ['Zurich', 'Geneva', 'Basel', 'Bern', 'Lausanne'],
  },
  {
    name: 'Sweden',
    aliases: ['Sverige', 'SE'],
    regionLabel: 'Europe',
    defaultTimezone: 'Europe/Stockholm',
    defaultCurrencyCode: 'SEK',
    defaultCurrencySymbol: 'kr',
    cities: ['Stockholm', 'Gothenburg', 'Malmö', 'Uppsala'],
  },
  {
    name: 'Greece',
    aliases: ['Hellas', 'GR'],
    regionLabel: 'Europe',
    defaultTimezone: 'Europe/Athens',
    defaultCurrencyCode: 'EUR',
    defaultCurrencySymbol: '€',
    cities: ['Athens', 'Thessaloniki', 'Patras', 'Heraklion'],
  },
  {
    name: 'Poland',
    aliases: ['Polska', 'PL'],
    regionLabel: 'Europe',
    defaultTimezone: 'Europe/Warsaw',
    defaultCurrencyCode: 'PLN',
    defaultCurrencySymbol: 'zł',
    cities: ['Warsaw', 'Krakow', 'Gdansk', 'Wroclaw', 'Poznan'],
  },
  {
    name: 'Ireland',
    aliases: ['IE'],
    regionLabel: 'Europe',
    defaultTimezone: 'Europe/Dublin',
    defaultCurrencyCode: 'EUR',
    defaultCurrencySymbol: '€',
    cities: ['Dublin', 'Cork', 'Galway', 'Limerick'],
  },
  {
    name: 'Tunisia',
    aliases: ['Tunisie', 'TN'],
    regionLabel: 'Middle East & Africa',
    defaultTimezone: 'Africa/Tunis',
    defaultCurrencyCode: 'TND',
    defaultCurrencySymbol: 'TND',
    cities: ['Tunis', 'Sfax', 'Sousse', 'Ariana', 'Bizerte', 'Gabès', 'Monastir', 'Nabeul'],
  },
  {
    name: 'Morocco',
    aliases: ['Maroc', 'MA'],
    regionLabel: 'Middle East & Africa',
    defaultTimezone: 'Africa/Casablanca',
    defaultCurrencyCode: 'MAD',
    defaultCurrencySymbol: 'MAD',
    cities: ['Casablanca', 'Rabat', 'Marrakech', 'Fes', 'Tangier', 'Agadir'],
  },
  {
    name: 'Egypt',
    aliases: ['EG'],
    regionLabel: 'Middle East & Africa',
    defaultTimezone: 'Africa/Cairo',
    defaultCurrencyCode: 'EGP',
    defaultCurrencySymbol: 'EGP',
    cities: ['Cairo', 'Alexandria', 'Giza', 'Sharm El Sheikh', 'Luxor', 'Mansoura'],
  },
  {
    name: 'Saudi Arabia',
    aliases: ['KSA', 'SA'],
    regionLabel: 'Middle East & Africa',
    defaultTimezone: 'Asia/Riyadh',
    defaultCurrencyCode: 'SAR',
    defaultCurrencySymbol: 'SAR',
    cities: ['Riyadh', 'Jeddah', 'Dammam', 'Mecca', 'Medina', 'Khobar'],
  },
  {
    name: 'United Arab Emirates',
    aliases: ['UAE', 'AE'],
    regionLabel: 'Middle East & Africa',
    defaultTimezone: 'Asia/Dubai',
    defaultCurrencyCode: 'AED',
    defaultCurrencySymbol: 'AED',
    cities: ['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman', 'Al Ain'],
  },
  {
    name: 'Qatar',
    aliases: ['QA'],
    regionLabel: 'Middle East & Africa',
    defaultTimezone: 'Asia/Qatar',
    defaultCurrencyCode: 'QAR',
    defaultCurrencySymbol: 'QAR',
    cities: ['Doha', 'Al Wakrah', 'Al Khor', 'Lusail'],
  },
  {
    name: 'Jordan',
    aliases: ['JO'],
    regionLabel: 'Middle East & Africa',
    defaultTimezone: 'Asia/Amman',
    defaultCurrencyCode: 'JOD',
    defaultCurrencySymbol: 'JOD',
    cities: ['Amman', 'Zarqa', 'Irbid', 'Aqaba'],
  },
  {
    name: 'Kuwait',
    aliases: ['KW'],
    regionLabel: 'Middle East & Africa',
    defaultTimezone: 'Asia/Kuwait',
    defaultCurrencyCode: 'KWD',
    defaultCurrencySymbol: 'KWD',
    cities: ['Kuwait City', 'Hawalli', 'Salmiya'],
  },
  {
    name: 'Lebanon',
    aliases: ['LB'],
    regionLabel: 'Middle East & Africa',
    defaultTimezone: 'Asia/Beirut',
    defaultCurrencyCode: 'USD',
    defaultCurrencySymbol: '$',
    cities: ['Beirut', 'Tripoli', 'Sidon', 'Byblos'],
  },
  {
    name: 'United States',
    aliases: ['USA', 'US', 'United States of America'],
    regionLabel: 'Americas',
    defaultTimezone: 'America/New_York',
    defaultCurrencyCode: 'USD',
    defaultCurrencySymbol: '$',
    cities: [
      'New York',
      'Los Angeles',
      'Chicago',
      'San Francisco',
      'Miami',
      'Austin',
      'Seattle',
      'Boston',
      'Houston',
      'Atlanta',
    ],
  },
  {
    name: 'Canada',
    aliases: ['CA'],
    regionLabel: 'Americas',
    defaultTimezone: 'America/Toronto',
    defaultCurrencyCode: 'CAD',
    defaultCurrencySymbol: 'CA$',
    cities: ['Toronto', 'Vancouver', 'Montreal', 'Calgary', 'Ottawa', 'Edmonton'],
  },
  {
    name: 'Brazil',
    aliases: ['Brasil', 'BR'],
    regionLabel: 'Americas',
    defaultTimezone: 'America/Sao_Paulo',
    defaultCurrencyCode: 'BRL',
    defaultCurrencySymbol: 'R$',
    cities: ['São Paulo', 'Rio de Janeiro', 'Brasília', 'Curitiba', 'Belo Horizonte'],
  },
  {
    name: 'Japan',
    aliases: ['JP'],
    regionLabel: 'Asia-Pacific',
    defaultTimezone: 'Asia/Tokyo',
    defaultCurrencyCode: 'JPY',
    defaultCurrencySymbol: '¥',
    cities: ['Tokyo', 'Osaka', 'Kyoto', 'Yokohama', 'Nagoya', 'Sapporo', 'Fukuoka'],
  },
  {
    name: 'South Korea',
    aliases: ['Korea', 'KR'],
    regionLabel: 'Asia-Pacific',
    defaultTimezone: 'Asia/Seoul',
    defaultCurrencyCode: 'KRW',
    defaultCurrencySymbol: '₩',
    cities: ['Seoul', 'Busan', 'Incheon', 'Daegu'],
  },
  {
    name: 'Singapore',
    aliases: ['SG'],
    regionLabel: 'Asia-Pacific',
    defaultTimezone: 'Asia/Singapore',
    defaultCurrencyCode: 'SGD',
    defaultCurrencySymbol: 'S$',
    cities: ['Singapore'],
  },
  {
    name: 'Australia',
    aliases: ['AU'],
    regionLabel: 'Asia-Pacific',
    defaultTimezone: 'Australia/Sydney',
    defaultCurrencyCode: 'AUD',
    defaultCurrencySymbol: 'A$',
    cities: ['Sydney', 'Melbourne', 'Brisbane', 'Perth', 'Adelaide'],
  },
];

export const COMMON_IANA_TIMEZONES: string[] = [
  'Europe/Istanbul',
  'Europe/Berlin',
  'Europe/London',
  'Europe/Paris',
  'Europe/Madrid',
  'Europe/Rome',
  'Europe/Amsterdam',
  'Europe/Vienna',
  'Europe/Zurich',
  'Europe/Stockholm',
  'Europe/Athens',
  'Europe/Warsaw',
  'Africa/Tunis',
  'Africa/Casablanca',
  'Africa/Cairo',
  'Asia/Riyadh',
  'Asia/Dubai',
  'Asia/Qatar',
  'Asia/Amman',
  'Asia/Beirut',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Sao_Paulo',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Asia/Singapore',
  'Australia/Sydney',
  'UTC',
];

const CONTINENT_DEFAULT_TIMEZONES: Record<string, string> = {
  turkey: 'Europe/Istanbul',
  europe: 'Europe/Berlin',
  'middle east & africa': 'Asia/Dubai',
  mena: 'Asia/Dubai',
  americas: 'America/New_York',
  'asia-pacific': 'Asia/Singapore',
  apac: 'Asia/Singapore',
};

export function findWorldCountry(
  countryOrRegion: string | null | undefined
): WorldCountryProfile | null {
  const key = normalizeCityName(countryOrRegion);
  if (!key) return null;
  return (
    WORLD_COUNTRIES.find(
      (c) =>
        normalizeCityName(c.name) === key ||
        c.aliases.some((alias) => normalizeCityName(alias) === key)
    ) ?? null
  );
}

/**
 * Returns preset cities for any named country (e.g. "Germany", "Tunisia") OR continent/world region.
 */
export function getCountryPresetCities(countryOrRegion: string | null | undefined): string[] {
  const key = normalizeCityName(countryOrRegion);
  if (!key) return [];

  const country = findWorldCountry(countryOrRegion);
  if (country) {
    return [...country.cities];
  }

  const macro = WORLD_CITY_REGIONS.find(
    (r) => normalizeCityName(r.label) === key || normalizeCityName(r.id) === key
  );
  if (macro) {
    return [...macro.cities];
  }

  return [];
}

/**
 * Infers the country name for a known city (e.g. "Berlin" -> "Germany", "Tunis" -> "Tunisia").
 */
export function inferCountryForCity(city: string | null | undefined): string | null {
  if (!city || !city.trim()) return null;
  const match = WORLD_COUNTRIES.find((c) => c.cities.some((ct) => areCitiesMatching(ct, city)));
  return match?.name ?? null;
}

/**
 * Resolves a valid IANA timezone for a country, region, or city.
 * Defaults to 'Europe/Istanbul' when unspecified for backward compatibility.
 */
export function getDefaultTimezoneForRegion(
  regionOrCountry: string | null | undefined,
  city?: string | null
): string {
  if (city && city.trim()) {
    const cityCountry = WORLD_COUNTRIES.find((c) =>
      c.cities.some((ct) => areCitiesMatching(ct, city))
    );
    if (cityCountry) {
      return cityCountry.defaultTimezone;
    }
  }

  const country = findWorldCountry(regionOrCountry);
  if (country) {
    return country.defaultTimezone;
  }

  const key = normalizeCityName(regionOrCountry);
  if (key && CONTINENT_DEFAULT_TIMEZONES[key]) {
    return CONTINENT_DEFAULT_TIMEZONES[key];
  }

  return 'Europe/Istanbul';
}

/**
 * Checks whether a city belongs to a given country or macro-region scope.
 */
export function isCityInCountryOrRegion(city: string, scopeRegion: string): boolean {
  const presets = getCountryPresetCities(scopeRegion);
  if (presets.length === 0) return false;
  return presets.some((presetCity) => areCitiesMatching(presetCity, city));
}

/**
 * Validates that an IANA timezone string is accepted by the JS Intl runtime.
 */
export function isValidIanaTimezone(tz: string | null | undefined): boolean {
  if (!tz || !tz.trim()) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}
