import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'CodeGate — make code quality part of every pull request',
  description: 'AST-based complexity, dependency-cycle, and dead-code checks for JavaScript and TypeScript. Free for public repositories.',
  metadataBase: new URL('https://codegate.dev'),
  openGraph: {
    title: 'CodeGate — a clear quality gate for every pull request',
    description: 'Fast, explainable code quality checks. No AI API bill.',
    type: 'website',
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
