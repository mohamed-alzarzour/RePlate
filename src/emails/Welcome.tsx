// Welcome Email Template
// Sent to new users after registration

import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from '@react-email/components';

interface WelcomeEmailProps {
  userName: string;
  email: string;
}

export function WelcomeEmail({
  userName = 'there',
  email = '',
}: WelcomeEmailProps) {
  const previewText = `Welcome to RePlate, ${userName}! Let's save some food together.`;

  return (
    <Html>
      <Head />
      <Preview>{previewText}</Preview>
      <Body style={main}>
        <Container style={container}>
          {/* Header */}
          <Section style={header}>
            <Text style={logo}>🍽️ RePlate</Text>
          </Section>

          {/* Welcome Banner */}
          <Section style={welcomeBanner}>
            <Text style={waveEmoji}>👋</Text>
            <Heading style={welcomeTitle}>Welcome to RePlate!</Heading>
            <Text style={welcomeSubtitle}>
              Hi {userName}, we're excited to have you join our mission to reduce food waste.
            </Text>
          </Section>

          {/* Introduction */}
          <Section style={contentSection}>
            <Text style={paragraph}>
              RePlate connects you with local restaurants offering delicious surplus food at 
              discounted prices. It's a win-win: you save money, and we save the planet! 🌍
            </Text>
          </Section>

          {/* Features */}
          <Section style={featuresSection}>
            <Text style={featuresTitle}>Here's what you can do:</Text>
            
            <Section style={featureItem}>
              <Text style={featureEmoji}>🔥</Text>
              <Text style={featureText}>
                <strong>Rescue Deals</strong> - Get meals at up to 70% off
              </Text>
            </Section>
            
            <Section style={featureItem}>
              <Text style={featureEmoji}>📍</Text>
              <Text style={featureText}>
                <strong>Find Local Spots</strong> - Discover restaurants near you
              </Text>
            </Section>
            
            <Section style={featureItem}>
              <Text style={featureEmoji}>🚀</Text>
              <Text style={featureText}>
                <strong>Fast Delivery</strong> - Get your food delivered quickly
              </Text>
            </Section>
            
            <Section style={featureItem}>
              <Text style={featureEmoji}>🌱</Text>
              <Text style={featureText}>
                <strong>Make an Impact</strong> - Every order helps reduce food waste
              </Text>
            </Section>
          </Section>

          {/* CTA Button */}
          <Section style={buttonSection}>
            <Button href="https://replate.com/search" style={ctaButton}>
              Explore Restaurants
            </Button>
          </Section>

          <Hr style={divider} />

          {/* Account Info */}
          <Section style={contentSection}>
            <Text style={accountInfo}>
              <strong>Your account:</strong> {email}
            </Text>
            <Text style={accountTip}>
              💡 Tip: Enable notifications in settings to never miss a rescue deal!
            </Text>
          </Section>

          {/* Footer */}
          <Section style={footer}>
            <Text style={footerText}>
              Questions? Reply to this email or reach us at{' '}
              <Link href="mailto:support@replate.com" style={footerLink}>
                support@replate.com
              </Link>
            </Text>
            <Text style={footerText}>
              © {new Date().getFullYear()} RePlate. Saving food, one meal at a time.
            </Text>
            <Text style={socialLinks}>
              <Link href="#" style={socialLink}>Twitter</Link> · 
              <Link href="#" style={socialLink}> Instagram</Link> · 
              <Link href="#" style={socialLink}> Facebook</Link>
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

const welcomeBanner = {
  background: 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)',
  padding: '40px',
  textAlign: 'center' as const,
};

const waveEmoji = {
  fontSize: '48px',
  margin: '0',
};

const welcomeTitle = {
  fontSize: '28px',
  fontWeight: 'bold',
  color: '#ffffff',
  margin: '15px 0 10px',
};

const welcomeSubtitle = {
  fontSize: '16px',
  color: '#dcfce7',
  margin: '0',
  lineHeight: '1.5',
};

const contentSection = {
  padding: '20px 40px',
};

const paragraph = {
  fontSize: '16px',
  color: '#374151',
  lineHeight: '1.6',
  margin: '0',
};

const featuresSection = {
  padding: '10px 40px 20px',
};

const featuresTitle = {
  fontSize: '18px',
  fontWeight: 'bold',
  color: '#111827',
  margin: '0 0 20px',
};

const featureItem = {
  marginBottom: '15px',
};

const featureEmoji = {
  fontSize: '24px',
  margin: '0',
  display: 'inline-block',
  width: '40px',
};

const featureText = {
  fontSize: '15px',
  color: '#374151',
  margin: '0',
  display: 'inline-block',
  verticalAlign: 'top',
};

const buttonSection = {
  padding: '10px 40px 30px',
  textAlign: 'center' as const,
};

const ctaButton = {
  backgroundColor: '#22c55e',
  borderRadius: '8px',
  color: '#ffffff',
  fontSize: '16px',
  fontWeight: 'bold',
  textDecoration: 'none',
  textAlign: 'center' as const,
  display: 'inline-block',
  padding: '14px 40px',
};

const divider = {
  borderColor: '#e5e7eb',
  margin: '0 40px',
};

const accountInfo = {
  fontSize: '14px',
  color: '#374151',
  margin: '0 0 10px',
};

const accountTip = {
  fontSize: '14px',
  color: '#6b7280',
  margin: '0',
  padding: '15px',
  backgroundColor: '#fef9c3',
  borderRadius: '8px',
};

const footer = {
  padding: '30px 40px',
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

const socialLinks = {
  fontSize: '12px',
  color: '#9ca3af',
  margin: '15px 0 0',
};

const socialLink = {
  color: '#6b7280',
  textDecoration: 'none',
};

export default WelcomeEmail;
