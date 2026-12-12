import { ImageResponse } from 'next/og';
import { SceneSocialImage } from '@/components/brand/SceneSocialImage';

export const dynamic = 'force-static';

export function GET() {
  return new ImageResponse(<SceneSocialImage />, {
    width: 1200,
    height: 630,
    headers: { 'Cache-Control': 'public, max-age=86400' },
  });
}
