// Order Confirmation Email Template
// Built with React Email components for beautiful transactional emails

import {
  Body,
  Container,
  Column,
  Head,
  Heading,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Row,
  Section,
  Text,
} from '@react-email/components';

interface OrderItem {
  name: string;
  quantity: number;
  price: number;
}

interface OrderConfirmationEmailProps {
  customerName: string;
  orderNumber: string;
  orderId: string;
  restaurantName: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  deliveryAddress: string;
  estimatedDelivery: string;
  trackingUrl?: string;
}

export function OrderConfirmationEmail({
  customerName = 'Customer',
  orderNumber = '#12345',
  orderId = 'abc123',
  restaurantName = 'Restaurant',
  items = [],
  subtotal = 0,
  deliveryFee = 0,
  total = 0,
  deliveryAddress = '',
  estimatedDelivery = '30-45 min',
  trackingUrl,
}: OrderConfirmationEmailProps) {
  const previewText = `Your order ${orderNumber} from ${restaurantName} is confirmed!`;

  return (
    <Html>
      <Head />
      <Preview>{previewText}</Preview>
      <Body style={main}>
        <Container style={container}>
          {/* Header */}
          <Section style={header}>
            <Heading style={logo}>🍽️ RePlate</Heading>
          </Section>

          {/* Order Confirmed Banner */}
          <Section style={confirmBanner}>
            <Text style={confirmIcon}>✅</Text>
            <Heading style={confirmTitle}>Order Confirmed!</Heading>
            <Text style={confirmSubtitle}>
              Thanks {customerName}! Your order is being prepared.
            </Text>
          </Section>

          {/* Order Details */}
          <Section style={orderDetails}>
            <Row>
              <Column>
                <Text style={labelText}>Order Number</Text>
                <Text style={valueText}>{orderNumber}</Text>
              </Column>
              <Column>
                <Text style={labelText}>Estimated Delivery</Text>
                <Text style={valueText}>{estimatedDelivery}</Text>
              </Column>
            </Row>
          </Section>

          <Hr style={divider} />

          {/* Restaurant */}
          <Section>
            <Text style={labelText}>From</Text>
            <Text style={restaurantText}>{restaurantName}</Text>
          </Section>

          {/* Items */}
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
                  <Text style={itemPrice}>₺{item.price.toFixed(2)}</Text>
                </Column>
              </Row>
            ))}
          </Section>

          <Hr style={divider} />

          {/* Totals */}
          <Section>
            <Row style={totalRow}>
              <Column>
                <Text style={totalLabel}>Subtotal</Text>
              </Column>
              <Column style={{ textAlign: 'right' }}>
                <Text style={totalValue}>₺{subtotal.toFixed(2)}</Text>
              </Column>
            </Row>
            <Row style={totalRow}>
              <Column>
                <Text style={totalLabel}>Delivery Fee</Text>
              </Column>
              <Column style={{ textAlign: 'right' }}>
                <Text style={totalValue}>₺{deliveryFee.toFixed(2)}</Text>
              </Column>
            </Row>
            <Row style={grandTotalRow}>
              <Column>
                <Text style={grandTotalLabel}>Total</Text>
              </Column>
              <Column style={{ textAlign: 'right' }}>
                <Text style={grandTotalValue}>₺{total.toFixed(2)}</Text>
              </Column>
            </Row>
          </Section>

          <Hr style={divider} />

          {/* Delivery Address */}
          <Section>
            <Text style={labelText}>Delivery Address</Text>
            <Text style={addressText}>{deliveryAddress}</Text>
          </Section>

          {/* Track Order Button */}
          {trackingUrl && (
            <Section style={buttonSection}>
              <Link href={trackingUrl} style={trackButton}>
                Track Your Order
              </Link>
            </Section>
          )}

          {/* Footer */}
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

// Styles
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
  color: '#22c55e',
  margin: '0',
};

const confirmBanner = {
  backgroundColor: '#f0fdf4',
  padding: '30px 40px',
  textAlign: 'center' as const,
};

const confirmIcon = {
  fontSize: '48px',
  margin: '0',
};

const confirmTitle = {
  fontSize: '24px',
  fontWeight: 'bold',
  color: '#166534',
  margin: '10px 0 5px',
};

const confirmSubtitle = {
  fontSize: '16px',
  color: '#4b5563',
  margin: '0',
};

const orderDetails = {
  padding: '20px 40px',
};

const labelText = {
  fontSize: '12px',
  color: '#6b7280',
  textTransform: 'uppercase' as const,
  margin: '0 0 5px',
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
  margin: '5px 0 0',
};

const divider = {
  borderColor: '#e5e7eb',
  margin: '20px 40px',
};

const sectionTitle = {
  fontSize: '14px',
  fontWeight: 'bold',
  color: '#374151',
  margin: '0 0 15px',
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
  padding: '5px 40px',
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

const grandTotalRow = {
  padding: '10px 40px',
  backgroundColor: '#f9fafb',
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
  color: '#22c55e',
  margin: '0',
};

const addressText = {
  fontSize: '14px',
  color: '#374151',
  margin: '5px 40px 0',
  lineHeight: '1.5',
};

const buttonSection = {
  padding: '30px 40px',
  textAlign: 'center' as const,
};

const trackButton = {
  backgroundColor: '#22c55e',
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
  color: '#22c55e',
  textDecoration: 'none',
};

export default OrderConfirmationEmail;
