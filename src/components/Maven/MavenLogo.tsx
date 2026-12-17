'use client';

import Image from 'next/image';

export function MavenLogo({ size = 24 }: { size?: number }) {
  return (
    <Image
      src="/atlaslayer-mark.png"
      alt="AtlasLayer"
      width={size}
      height={size}
      priority
      style={{ display: 'block', objectFit: 'contain' }}
    />
  );
}

export function MavenLogoLockup({ height = 36 }: { height?: number }) {
  const width = Math.round((height * 1034) / 222);
  return (
    <Image
      src="/atlaslayer-logo.png"
      alt="AtlasLayer Geospatial Intelligence"
      width={width}
      height={height}
      priority
      style={{ display: 'block', height, width: 'auto', objectFit: 'contain' }}
    />
  );
}
