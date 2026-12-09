export interface Address {
  id: string;
  label: string;
  street: string;
  apartment?: string | null;
  city: string;
  state: string;
  zipCode: string;
  country: string;
  latitude: number;
  longitude: number;
  instructions?: string | null;
  isDefault: boolean;
}
