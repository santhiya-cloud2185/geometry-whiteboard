import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Geometry Whiteboard',
  description:
    'Interactive Geometry Whiteboard Web Application for an online education academy.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
