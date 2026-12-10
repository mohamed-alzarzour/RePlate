// Order Confirmation Email Template — Exact itemized financial breakdown
import {
  Body,
  Container,
  Column,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Row,
  Section,
  Text,
} from '@react-email/components';
import { formatMoney } from '@/lib/currency';

interface OrderItem {
  name: string;
  quantity: number;
  price: number;
}

interface OrderConfirmationEmailProps {
  customerName: string;
  orderNumber: string;
  orderId?: string;
  restaurantName: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  serviceFee?: number;
  tax?: number;
  tip?: number;
  discount?: number;
  total: number;
  currency?: string;
  handoffPin?: string | null;
  deliveryAddress: string;
  estimatedDelivery: string;
  trackingUrl?: string;
}

export function OrderConfirmationEmail({
  customerName = 'Customer',
  orderNumber = '#12345',
  restaurantName = 'Restaurant',
  items = [],
  subtotal = 0,
  deliveryFee = 0,
  serviceFee = 0,
  tax = 0,
  tip = 0,
  discount = 0,
  total = 0,
  currency = 'TRY',
  handoffPin = null,
  deliveryAddress = '',
  estimatedDelivery = '30-45 min',
  trackingUrl,
}: OrderConfirmationEmailProps) {
  const fmt = (val: number) => formatMoney(val, currency);
  const previewText = `Your order ${orderNumber} from ${restaurantName} is confirmed!`;

  return (
    <Html>
      <Head />
      <Preview>{previewText}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={header}>
            <Heading style={logo}>RePlate</Heading>
          </Section>

          <Section style={confirmBanner}>
            <Heading style={confirmTitle}>Order Confirmed!</Heading>
            <Text style={confirmSubtitle}>
              Thanks {customerName}! Your order has been sent to {restaurantName}.
            </Text>
          </Section>

          <Section style={orderDetails}>
            <Row>
              <Column>
                <Text style={labelText}>Order Number</Text>
                <Text style={valueText}>{orderNumber}</Text>
              </Column>
              <Column>
                <Text style={labelText}>Estimated Time</Text>
                <Text style={valueText}>{estimatedDelivery}</Text>
              </Column>
            </Row>
          </Section>

          <Hr style={divider} />

          <Section style={paddedSection}>
            <Text style={labelText}>From</Text>
            <Text style={restaurantText}>{restaurantName}</Text>
          </Section>

          <Section style={itemsSection}>
            <Text style={sectionTitle}>Order Summary</Text>
            {items.map((item, index) => (
              <Row key={index} style={itemRow}>
                <Column style={{ width: '70%' }}>
                  <Text style={itemName}>
                    {item.quantity}x {item.name}
                  </Text>
                </Column>
                <Column style={{ width: '30%', textAlign: 'right' }}>
                  <Text style={itemPrice}>{fmt(item.price)}</Text>
                </Column>
              </Row>
            ))}
          </Section>

          <Hr style={divider} />

          <Section>
            <Row style={totalRow}>
              <Column>
                <Text style={totalLabel}>Subtotal</Text>
              </Column>
              <Column style={{ textAlign: 'right' }}>
                <Text style={totalValue}>{fmt(subtotal)}</Text>
              </Column>
            </Row>
            <Row style={totalRow}>
              <Column>
                <Text style={totalLabel}>Delivery Fee</Text>
              </Column>
              <Column style={{ textAlign: 'right' }}>
                <Text style={totalValue}>
                  {deliveryFee === 0 ? 'Free' : fmt(deliveryFee)}
                </Text>
              </Column>
            </Row>
            {serviceFee > 0 && (
              <Row style={totalRow}>
                <Column>
                  <Text style={totalLabel}>Service Fee</Text>
                </Column>
                <Column style={{ textAlign: 'right' }}>
                  <Text style={totalValue}>{fmt(serviceFee)}</Text>
                </Column>
              </Row>
            )}
            {tax > 0 && (
              <Row style={totalRow}>
                <Column>
                  <Text style={totalLabel}>VAT / Tax</Text>
                </Column>
                <Column style={{ textAlign: 'right' }}>
                  <Text style={totalValue}>{fmt(tax)}</Text>
                </Column>
              </Row>
            )}
            {tip > 0 && (
              <Row style={totalRow}>
                <Column>
                  <Text style={totalLabel}>Courier Tip</Text>
                </Column>
                <Column style={{ textAlign: 'right' }}>
                  <Text style={totalValue}>{fmt(tip)}</Text>
                </Column>
              </Row>
            )}
            {discount > 0 && (
              <Row style={totalRow}>
                <Column>
                  <Text style={discountLabel}>Promo Discount</Text>
                </Column>
                <Column style={{ textAlign: 'right' }}>
                  <Text style={discountValue}>-{fmt(discount)}</Text>
                </Column>
              </Row>
            )}
            <Row style={grandTotalRow}>
              <Column>
                <Text style={grandTotalLabel}>Total</Text>
              </Column>
              <Column style={{ textAlign: 'right' }}>
                <Text style={grandTotalValue}>{fmt(total)}</Text>
              </Column>
            </Row>
          </Section>

          <Hr style={divider} />

          <Section style={paddedSection}>
            <Text style={labelText}>Delivery / Pickup Details</Text>
            <Text style={addressText}>{deliveryAddress}</Text>
          </Section>

          {handoffPin && (
            <Section
              style={{
                backgroundColor: '#ecfdf5',
                border: '1px solid #a7f3d0',
                borderRadius: '12px',
                padding: '16px',
                margin: '16px 24px',
                textAlign: 'center' as const,
              }}
            >
              <Text
                style={{
                  color: '#065f46',
                  fontSize: '12px',
                  fontWeight: 'bold',
                  margin: '0 0 4px',
                  textTransform: 'uppercase' as const,
                }}
              >
                Your Nightly Rescue Handoff PIN
              </Text>
              <Text
                style={{
                  color: '#047857',
                  fontSize: '24px',
                  fontWeight: 'bold',
                  letterSpacing: '3px',
                  margin: '4px 0',
                  fontFamily: 'monospace',
                }}
              >
                {handoffPin}
              </Text>
              <Text style={{ color: '#065f46', fontSize: '12px', margin: '4px 0 0' }}>
                Share this 6-digit PIN with your courier at the door or restaurant staff at pickup
                to confirm meal handoff.
              </Text>
            </Section>
          )}

          {trackingUrl && (
            <Section style={buttonSection}>
              <Link href={trackingUrl} style={trackButton}>
                Track Your Order
              </Link>
            </Section>
          )}

          <Section style={footer}>
            <Text style={footerText}>
              Need help? Contact us at{' '}
              <Link href="mailto:support@replate.com" style={footerLink}>
                support@replate.com
              </Link>
            </Text>
            <Text style={footerText}>
              © {new Date().getFullYear()} RePlate. Saving food, one meal at a time.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

const main = {
  backgroundColor: '#f6f9fc',
  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
};

const container = {
  backgroundColor: '#ffffff',
  margin: '0 auto',
  padding: '20px 0',
  maxWidth: '600px',
  borderRadius: '8px',
};

const header = {
  padding: '20px 40px',
  textAlign: 'center' as const,
};

const logo = {
  fontSize: '28px',
  fontWeight: 'bold',
  color: '#16a34a',
  margin: '0',
};

const confirmBanner = {
  backgroundColor: '#f0fdf4',
  padding: '28px 40px',
  textAlign: 'center' as const,
};

const confirmTitle = {
  fontSize: '24px',
  fontWeight: 'bold',
  color: '#166534',
  margin: '0 0 8px',
};

const confirmSubtitle = {
  fontSize: '15px',
  color: '#4b5563',
  margin: '0',
};

const orderDetails = {
  padding: '20px 40px',
};

const paddedSection = {
  padding: '0 40px',
};

const labelText = {
  fontSize: '12px',
  color: '#6b7280',
  textTransform: 'uppercase' as const,
  margin: '0 0 4px',
};

const valueText = {
  fontSize: '16px',
  fontWeight: 'bold',
  color: '#111827',
  margin: '0',
};

const restaurantText = {
  fontSize: '18px',
  fontWeight: 'bold',
  color: '#111827',
  margin: '4px 0 16px',
};

const divider = {
  borderColor: '#e5e7eb',
  margin: '20px 40px',
};

const sectionTitle = {
  fontSize: '14px',
  fontWeight: 'bold',
  color: '#374151',
  margin: '0 0 14px',
};

const itemsSection = {
  padding: '0 40px',
};

const itemRow = {
  marginBottom: '10px',
};

const itemName = {
  fontSize: '14px',
  color: '#374151',
  margin: '0',
};

const itemPrice = {
  fontSize: '14px',
  color: '#374151',
  margin: '0',
};

const totalRow = {
  padding: '4px 40px',
};

const totalLabel = {
  fontSize: '14px',
  color: '#6b7280',
  margin: '0',
};

const totalValue = {
  fontSize: '14px',
  color: '#374151',
  margin: '0',
};

const discountLabel = {
  fontSize: '14px',
  color: '#16a34a',
  fontWeight: 'bold',
  margin: '0',
};

const discountValue = {
  fontSize: '14px',
  color: '#16a34a',
  fontWeight: 'bold',
  margin: '0',
};

const grandTotalRow = {
  padding: '12px 40px',
  backgroundColor: '#f9fafb',
  marginTop: '6px',
};

const grandTotalLabel = {
  fontSize: '16px',
  fontWeight: 'bold',
  color: '#111827',
  margin: '0',
};

const grandTotalValue = {
  fontSize: '18px',
  fontWeight: 'bold',
  color: '#16a34a',
  margin: '0',
};

const addressText = {
  fontSize: '14px',
  color: '#374151',
  margin: '4px 0 0',
  lineHeight: '1.5',
};

const buttonSection = {
  padding: '28px 40px',
  textAlign: 'center' as const,
};

const trackButton = {
  backgroundColor: '#16a34a',
  borderRadius: '8px',
  color: '#ffffff',
  fontSize: '16px',
  fontWeight: 'bold',
  textDecoration: 'none',
  textAlign: 'center' as const,
  display: 'inline-block',
  padding: '14px 30px',
};

const footer = {
  padding: '20px 40px',
  textAlign: 'center' as const,
};

const footerText = {
  fontSize: '12px',
  color: '#6b7280',
  margin: '5px 0',
};

const footerLink = {
  color: '#16a34a',
  textDecoration: 'none',
};

export default OrderConfirmationEmail;
