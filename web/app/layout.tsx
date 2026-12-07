import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AppStateProvider } from '@/components/AppState';
import Header from '@/components/Header';

export const metadata: Metadata = {
  title: '택체크 · 진짜 할인 확인',
  description: '신발·의류 할인이 진짜인지 가격 기록으로 확인하는 서비스 (시연용 가상 데이터)',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Do+Hyeon&family=Gothic+A1:wght@400;500;700;800&family=Archivo+Narrow:wght@500;700&display=swap" />
      </head>
      <body>
        <AppStateProvider>
          <Header />
          <main className="wrap">{children}</main>
          <footer className="wrap">
            택체크는 비상업 학습 프로젝트입니다. 이 화면의 상품, 브랜드, 쇼핑몰, 가격은 모두 시연용 가상 데이터입니다.
          </footer>
        </AppStateProvider>
      </body>
    </html>
  );
}
