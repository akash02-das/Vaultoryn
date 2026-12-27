import type { Metadata } from "next";
import { Inter, Noto_Sans_Bengali, Sora } from "next/font/google";
import { ThemeProvider } from "next-themes";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const sora = Sora({ subsets: ["latin"], variable: "--font-sora" });
const bengali = Noto_Sans_Bengali({ subsets: ["bengali"], variable: "--font-bengali" });

export const metadata: Metadata = {
  title: { default: "Vaultoryn", template: "%s · Vaultoryn" },
  description: "Your financial world, in one vault.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${sora.variable} ${bengali.variable}`}
    >
      {/* Extensions such as ColorZilla add attributes to <body> before React loads. This
          silences only this element's own attributes, not mismatches inside it. */}
      <body suppressHydrationWarning className="min-h-dvh font-sans antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
