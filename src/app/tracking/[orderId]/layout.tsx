interface LayoutProps {
  children: React.ReactNode;
  params: Promise<{ orderId: string }>;
}

export async function generateMetadata({ params }: LayoutProps) {
  const { orderId } = await params;
  return {
    title: `Track Order #${orderId.slice(0, 8)} | RePlate`,
    description: `Track the live status of your order on RePlate.`,
  };
}

export default function TrackingLayout({ children }: LayoutProps) {
  return <>{children}</>;
}
