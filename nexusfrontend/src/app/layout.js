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
                var storedPreset = localStorage.getItem('nn_preset') || 'glacierCobalt';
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
                  glacierCobalt: {
                    dark: { canvas: '#07080B', surface: '#101218', surfaceElevated: '#171A23', accent: '#3B82F6', accentSecondary: '#38BDF8', accentSoft: 'rgba(59,130,246,0.12)', accentFg: '#FFFFFF', textPrimary: '#F8FAFC', textSecondary: '#94A3B8', textMuted: '#64748B', borderSubtle: 'rgba(255,255,255,0.08)', success: '#10B981', glassBg: 'rgba(18,21,30,0.72)', glassBorder: 'rgba(255,255,255,0.10)', glassHighlight: 'rgba(255,255,255,0.08)' },
                    light: { canvas: '#E8ECF2', surface: '#FFFFFF', surfaceElevated: '#F3F5F9', accent: '#2563EB', accentSecondary: '#0284C7', accentSoft: 'rgba(37,99,235,0.10)', accentFg: '#FFFFFF', textPrimary: '#0F172A', textSecondary: '#475569', textMuted: '#64748B', borderSubtle: 'rgba(15,23,42,0.08)', success: '#10B981', glassBg: 'rgba(255,255,255,0.76)', glassBorder: 'rgba(15,23,42,0.08)', glassHighlight: 'rgba(255,255,255,0.90)' }
                  },
                  arcticEmerald: {
                    dark: { canvas: '#07080B', surface: '#101218', surfaceElevated: '#171A23', accent: '#14B8A6', accentSecondary: '#34D399', accentSoft: 'rgba(20,184,166,0.12)', accentFg: '#FFFFFF', textPrimary: '#F8FAFC', textSecondary: '#94A3B8', textMuted: '#64748B', borderSubtle: 'rgba(255,255,255,0.08)', success: '#10B981', glassBg: 'rgba(18,22,28,0.72)', glassBorder: 'rgba(255,255,255,0.10)', glassHighlight: 'rgba(255,255,255,0.08)' },
                    light: { canvas: '#E8ECF2', surface: '#FFFFFF', surfaceElevated: '#F3F5F9', accent: '#0D9488', accentSecondary: '#059669', accentSoft: 'rgba(13,148,136,0.10)', accentFg: '#FFFFFF', textPrimary: '#0F172A', textSecondary: '#475569', textMuted: '#64748B', borderSubtle: 'rgba(15,23,42,0.08)', success: '#10B981', glassBg: 'rgba(255,255,255,0.76)', glassBorder: 'rgba(15,23,42,0.08)', glassHighlight: 'rgba(255,255,255,0.90)' }
                  },
                  titaniumMono: {
                    dark: { canvas: '#07080B', surface: '#101218', surfaceElevated: '#171A23', accent: '#E2E8F0', accentSecondary: '#38BDF8', accentSoft: 'rgba(226,232,240,0.12)', accentFg: '#0F172A', textPrimary: '#F8FAFC', textSecondary: '#94A3B8', textMuted: '#64748B', borderSubtle: 'rgba(255,255,255,0.08)', success: '#10B981', glassBg: 'rgba(18,20,24,0.72)', glassBorder: 'rgba(255,255,255,0.10)', glassHighlight: 'rgba(255,255,255,0.08)' },
                    light: { canvas: '#E8ECF2', surface: '#FFFFFF', surfaceElevated: '#F3F5F9', accent: '#0F172A', accentSecondary: '#0284C7', accentSoft: 'rgba(15,23,42,0.08)', accentFg: '#FFFFFF', textPrimary: '#0F172A', textSecondary: '#475569', textMuted: '#64748B', borderSubtle: 'rgba(15,23,42,0.08)', success: '#10B981', glassBg: 'rgba(255,255,255,0.76)', glassBorder: 'rgba(15,23,42,0.08)', glassHighlight: 'rgba(255,255,255,0.90)' }
                  }
                };
                var p = presets[storedPreset] || presets.glacierCobalt;
                var t = p[mode];
                if (t) {
                  root.style.setProperty('--color-canvas', t.canvas);
                  root.style.setProperty('--color-surface', t.surface);
                  root.style.setProperty('--color-surface-elevated', t.surfaceElevated);
                  root.style.setProperty('--glass-bg', t.glassBg);
                  root.style.setProperty('--glass-border', t.glassBorder);
                  root.style.setProperty('--glass-highlight', t.glassHighlight);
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
