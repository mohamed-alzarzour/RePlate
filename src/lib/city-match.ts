/**
 * Turkish & international diacritic-safe city comparison helper.
 * Ensures e.g. "Karabük" matches "Karabuk" and "İstanbul" matches "Istanbul",
 * while strictly distinguishing different cities ("Karabük" vs "Ankara").
 */
export function normalizeCityName(city: string | null | undefined): string {
  if (!city) return '';
  return city
    .trim()
    .replace(/İ/g, 'I')
    .replace(/ı/g, 'i')
    .replace(/Ğ/g, 'G')
    .replace(/ğ/g, 'g')
    .replace(/Ü/g, 'U')
    .replace(/ü/g, 'u')
    .replace(/Ş/g, 'S')
    .replace(/ş/g, 's')
    .replace(/Ö/g, 'O')
    .replace(/ö/g, 'o')
    .replace(/Ç/g, 'C')
    .replace(/ç/g, 'c')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function areCitiesMatching(
  cityA: string | null | undefined,
  cityB: string | null | undefined
): boolean {
  const a = normalizeCityName(cityA);
  const b = normalizeCityName(cityB);
  if (!a || !b) return false;
  return a === b;
}

/**
 * Checks whether a delivery target (explicit deliveryCity, or fallback inside deliveryAddress)
 * matches the restaurant's operating city.
 */
export function isDeliveryInRestaurantCity(params: {
  deliveryCity?: string | null;
  deliveryAddress?: string | null;
  restaurantCity: string;
}): boolean {
  const targetRest = normalizeCityName(params.restaurantCity);
  if (!targetRest) return true;

  const explicitCity = normalizeCityName(params.deliveryCity);
  if (explicitCity) {
    return explicitCity === targetRest;
  }

  // Fallback when API caller omits deliveryCity but includes it inside deliveryAddress
  const normalizedAddr = normalizeCityName(params.deliveryAddress);
  if (!normalizedAddr) return false;
  const escaped = targetRest.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[,\\s/-])${escaped}($|[,\\s/-])`).test(normalizedAddr);
}
