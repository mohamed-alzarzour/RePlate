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
  appUrl?: string;
  verificationUrl?: string;
}

export function WelcomeEmail({
  userName = 'there',
  email = '',
  appUrl = 'http://localhost:3000',
  verificationUrl,
}: WelcomeEmailProps) {
  const previewText = `Welcome to RePlate, ${userName}! Let's save some food together.`;

  return (
    <Html>
      <Head />
      <Preview>{previewText}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={header}>
            <Text style={logo}>RePlate</Text>
          </Section>

          <Section style={welcomeBanner}>
            <Heading style={welcomeTitle}>Welcome to RePlate!</Heading>
            <Text style={welcomeSubtitle}>
              Hi {userName}, we are excited to have you join our mission to reduce food waste.
            </Text>
          </Section>

          <Section style={contentSection}>
            <Text style={paragraph}>
              RePlate connects you with local restaurants offering freshly prepared meals and
              nightly surplus food deals at up to 50% off.
            </Text>
          </Section>

          {verificationUrl && (
            <Section style={buttonSection}>
              <Button href={verificationUrl} style={verifyButton}>
                Verify Your Email Address
              </Button>
              <Text style={verifyHint}>
                Or copy this link into your browser: {verificationUrl}
              </Text>
            </Section>
          )}

          <Section style={buttonSection}>
            <Button href={`${appUrl}/search`} style={ctaButton}>
              Explore Restaurants
            </Button>
          </Section>

          <Hr style={divider} />

          <Section style={contentSection}>
            <Text style={accountInfo}>
              <strong>Your account:</strong> {email}
            </Text>
            <Text style={accountTip}>
              Tip: Enable notifications in your profile settings to get alerted when Nightly Rescue
              deals go live near you.
            </Text>
          </Section>

          <Section style={footer}>
            <Text style={footerText}>
              Questions? Reach us at{' '}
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

const welcomeBanner = {
  backgroundColor: '#16a34a',
  background: 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)',
  padding: '36px 40px',
  textAlign: 'center' as const,
};

const welcomeTitle = {
  fontSize: '28px',
  fontWeight: 'bold',
  color: '#ffffff',
  margin: '0 0 10px',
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

const buttonSection = {
  padding: '10px 40px 20px',
  textAlign: 'center' as const,
};

const verifyButton = {
  backgroundColor: '#ea580c',
  borderRadius: '8px',
  color: '#ffffff',
  fontSize: '16px',
  fontWeight: 'bold',
  textDecoration: 'none',
  textAlign: 'center' as const,
  display: 'inline-block',
  padding: '14px 36px',
};

const verifyHint = {
  fontSize: '12px',
  color: '#6b7280',
  margin: '10px 0 0',
  wordBreak: 'break-all' as const,
};

const ctaButton = {
  backgroundColor: '#16a34a',
  borderRadius: '8px',
  color: '#ffffff',
  fontSize: '15px',
  fontWeight: 'bold',
  textDecoration: 'none',
  textAlign: 'center' as const,
  display: 'inline-block',
  padding: '12px 32px',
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
  padding: '24px 40px',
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

export default WelcomeEmail;
