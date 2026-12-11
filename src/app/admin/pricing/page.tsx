// Redirect legacy /admin/pricing route into the Delivery Pricing tab inside /admin/couriers
import { redirect } from 'next/navigation';

export default function LegacyAdminDeliveryPricingRedirect() {
  redirect('/admin/couriers?tab=pricing');
}
