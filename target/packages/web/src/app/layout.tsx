export const metadata = {
  title: 'Load Testing Platform',
  description: 'AI-powered load testing platform',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
