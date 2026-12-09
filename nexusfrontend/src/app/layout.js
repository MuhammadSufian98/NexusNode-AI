import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import LayoutWrapper from "@/components/LayoutWrapper";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport = {
  width: "device-width",
  initialScale: 1,
  minimumScale: 1,
  userScalable: true,
};

export const metadata = {
  title: "NexusNode AI | Neural Document Intelligence",
  description:
    "Advanced RAG system for interacting with PDFs using neural vector mapping.",
  keywords: ["AI", "PDF Chat", "RAG", "NexusNode", "Neural Retrieval"],
  authors: [{ name: "Sufian" }],
  icons: {
    icon: "/favicon/logo.png",
    shortcut: "/favicon/logo.png",
    apple: "/favicon/logo.png",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/favicon/logo.png" sizes="any" />
        <link rel="shortcut icon" href="/favicon/logo.png" />
        <link rel="apple-touch-icon" href="/favicon/logo.png" />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){
              try {
                localStorage.removeItem('nn_theme');
                localStorage.removeItem('nn_mode');
                localStorage.removeItem('nn_preset');
                var root = document.documentElement;
                root.classList.remove('dark');
                root.style.colorScheme = 'light';
                root.style.setProperty('--color-canvas', '#F9F9F8');
                root.style.setProperty('--color-sidebar', '#F2F2F0');
                root.style.setProperty('--color-surface', '#FFFFFF');
                root.style.setProperty('--color-surface-elevated', '#F3F3F1');
                root.style.setProperty('--color-accent', '#C96442');
                root.style.setProperty('--color-accent-secondary', '#B45309');
                root.style.setProperty('--color-accent-soft', 'rgba(201,100,66,0.12)');
                root.style.setProperty('--color-accent-fg', '#FFFFFF');
                root.style.setProperty('--color-text-primary', '#18181B');
                root.style.setProperty('--color-text-secondary', '#52525B');
                root.style.setProperty('--color-text-muted', '#8E8E93');
                root.style.setProperty('--color-border-subtle', '#E5E5E2');
                root.style.setProperty('--color-success', '#10B981');
                root.style.setProperty('--canvas', '#F9F9F8');
                root.style.setProperty('--surface', '#FFFFFF');
                root.style.setProperty('--surface-elevated', '#F3F3F1');
                root.style.setProperty('--border-subtle', '#E5E5E2');
                root.style.setProperty('--text-primary', '#18181B');
                root.style.setProperty('--text-secondary', '#52525B');
                root.style.setProperty('--text-muted', '#8E8E93');
              } catch (e) {}
            })();`,
          }}
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased flex flex-col min-h-screen bg-canvas text-text-primary`}
      >
        <LayoutWrapper>{children}</LayoutWrapper>
      </body>
    </html>
  );
}
