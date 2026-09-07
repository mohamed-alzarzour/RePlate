import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/presentation/components/layout";
import { auth } from "@/lib/auth";
import { Providers } from "./providers";
import { SupportButtonWrapper } from "@/presentation/components/layout/SupportButtonWrapper";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "RePlate",
  description: "Food Delivery & Nightly Rescue",
  manifest: "/manifest.json",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#22c55e",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Get session for navbar
  const session = await auth();
  
  return (
    <html lang="en">
      <body className={`${inter.variable} font-sans antialiased`}>
        <Providers>
          <Navbar user={session?.user || null} />
          {children}
          <SupportButtonWrapper />
        </Providers>
      </body>
    </html>
  );
}
