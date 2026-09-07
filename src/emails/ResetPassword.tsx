import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Text,
  Tailwind,
  Link,
} from '@react-email/components';

interface ResetPasswordEmailProps {
  email: string;
  resetLink: string;
}

export const ResetPasswordEmail = ({
  email = 'user@example.com',
  resetLink = 'https://replate.com/reset-password?token=xxx',
}: ResetPasswordEmailProps) => {
  return (
    <Html>
      <Head />
      <Preview>Reset your RePlate password</Preview>
      <Tailwind>
        <Body className="bg-gray-100 font-sans">
          <Container className="bg-white mx-auto my-8 p-8 rounded-lg shadow-sm max-w-[500px]">
            {/* Header */}
            <Section className="mb-6">
              <Heading className="text-2xl font-bold text-green-600 m-0">RePlate</Heading>
            </Section>

            {/* Content */}
            <Section className="mb-6">
              <Heading className="text-xl font-bold text-gray-900 mb-4">
                Reset your password
              </Heading>
              
              <Text className="text-gray-600 mb-4">
                We received a request to reset the password for the account associated with <strong>{email}</strong>.
              </Text>

              <Text className="text-gray-600 mb-6">
                Click the button below to choose a new password. This link will expire in 1 hour.
              </Text>

              <Button
                className="bg-green-600 text-white px-6 py-3 rounded-lg font-medium text-center block w-full no-underline"
                href={resetLink}
              >
                Reset Password
              </Button>
            </Section>

            {/* Warning */}
            <Section className="mb-6">
              <Text className="text-gray-500 text-sm">
                If you didn't request a password reset, you can safely ignore this email. Your password will not change.
              </Text>
            </Section>

            {/* Footer */}
            <Section className="border-t border-gray-200 pt-6">
              <Text className="text-xs text-gray-500 text-center">
                © {new Date().getFullYear()} RePlate. All rights reserved.
              </Text>
            </Section>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
};

export default ResetPasswordEmail;
