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
                var storedTheme = localStorage.getItem('nn_theme') || localStorage.getItem('nn_mode');
                var storedPreset = localStorage.getItem('nn_preset') || 'slateIndigo';
                if (storedPreset === 'glacierCobalt') storedPreset = 'slateIndigo';
                if (storedPreset === 'titaniumMono') storedPreset = 'claudeTerracotta';
                if (storedPreset === 'arcticEmerald') storedPreset = 'emeraldSage';
                var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
                var mode = storedTheme || (prefersDark ? 'dark' : 'light');
                var root = document.documentElement;
                if (mode === 'dark') {
                  root.classList.add('dark');
                  root.style.colorScheme = 'dark';
                } else {
                  root.classList.remove('dark');
                  root.style.colorScheme = 'light';
                }
                var presets = {
                  slateIndigo: {
                    dark: { canvas: '#131314', sidebar: '#1A1A1C', surface: '#1E1F22', surfaceElevated: '#28292D', accent: '#60A5FA', accentSecondary: '#93C5FD', accentSoft: 'rgba(96,165,250,0.12)', accentFg: '#0F172A', textPrimary: '#F4F4F5', textSecondary: '#A1A1AA', textMuted: '#71717A', borderSubtle: '#2E3035', success: '#10B981' },
                    light: { canvas: '#F9F9F8', sidebar: '#F2F2F0', surface: '#FFFFFF', surfaceElevated: '#F3F3F1', accent: '#2563EB', accentSecondary: '#1D4ED8', accentSoft: 'rgba(37,99,235,0.10)', accentFg: '#FFFFFF', textPrimary: '#18181B', textSecondary: '#52525B', textMuted: '#8E8E93', borderSubtle: '#E5E5E2', success: '#10B981' }
                  },
                  claudeTerracotta: {
                    dark: { canvas: '#131314', sidebar: '#1A1A1C', surface: '#1E1F22', surfaceElevated: '#28292D', accent: '#E07A57', accentSecondary: '#F97316', accentSoft: 'rgba(224,122,87,0.14)', accentFg: '#FFFFFF', textPrimary: '#F4F4F5', textSecondary: '#A1A1AA', textMuted: '#71717A', borderSubtle: '#2E3035', success: '#10B981' },
                    light: { canvas: '#F9F9F8', sidebar: '#F2F2F0', surface: '#FFFFFF', surfaceElevated: '#F3F3F1', accent: '#C96442', accentSecondary: '#B45309', accentSoft: 'rgba(201,100,66,0.10)', accentFg: '#FFFFFF', textPrimary: '#18181B', textSecondary: '#52525B', textMuted: '#8E8E93', borderSubtle: '#E5E5E2', success: '#10B981' }
                  },
                  emeraldSage: {
                    dark: { canvas: '#131314', sidebar: '#1A1A1C', surface: '#1E1F22', surfaceElevated: '#28292D', accent: '#2DD4BF', accentSecondary: '#5EEAD4', accentSoft: 'rgba(45,212,191,0.12)', accentFg: '#0F172A', textPrimary: '#F4F4F5', textSecondary: '#A1A1AA', textMuted: '#71717A', borderSubtle: '#2E3035', success: '#10B981' },
                    light: { canvas: '#F9F9F8', sidebar: '#F2F2F0', surface: '#FFFFFF', surfaceElevated: '#F3F3F1', accent: '#0D9488', accentSecondary: '#0F766E', accentSoft: 'rgba(13,148,136,0.10)', accentFg: '#FFFFFF', textPrimary: '#18181B', textSecondary: '#52525B', textMuted: '#8E8E93', borderSubtle: '#E5E5E2', success: '#10B981' }
                  }
                };
                presets.glacierCobalt = presets.slateIndigo;
                presets.titaniumMono = presets.claudeTerracotta;
                presets.arcticEmerald = presets.emeraldSage;
                var p = presets[storedPreset] || presets.slateIndigo;
                var t = p[mode];
                if (t) {
                  root.style.setProperty('--color-canvas', t.canvas);
                  root.style.setProperty('--color-sidebar', t.sidebar);
                  root.style.setProperty('--color-surface', t.surface);
                  root.style.setProperty('--color-surface-elevated', t.surfaceElevated);
                  root.style.setProperty('--color-accent', t.accent);
                  root.style.setProperty('--color-accent-secondary', t.accentSecondary);
                  root.style.setProperty('--color-accent-soft', t.accentSoft);
                  root.style.setProperty('--color-accent-fg', t.accentFg);
                  root.style.setProperty('--color-text-primary', t.textPrimary);
                  root.style.setProperty('--color-text-secondary', t.textSecondary);
                  root.style.setProperty('--color-text-muted', t.textMuted);
                  root.style.setProperty('--color-border-subtle', t.borderSubtle);
                  root.style.setProperty('--color-success', t.success);
                  root.style.setProperty('--canvas', t.canvas);
                }
                  root.style.setProperty('--surface', t.surface);
                  root.style.setProperty('--surface-elevated', t.surfaceElevated);
                  root.style.setProperty('--border-subtle', t.borderSubtle);
                  root.style.setProperty('--text-primary', t.textPrimary);
                  root.style.setProperty('--text-secondary', t.textSecondary);
                  root.style.setProperty('--text-muted', t.textMuted);
                }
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
