'use client';

export function MavenLogo({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle cx="18" cy="18" r="14" stroke="#4C90F0" strokeWidth="1.75" strokeOpacity="0.88" />
      <path
        d="M18 1.5V6.5M18 29.5V34.5M1.5 18H6.5M29.5 18H34.5"
        stroke="#4C90F0"
        strokeWidth="1.75"
        strokeLinecap="square"
      />
      <polygon
        points="18,8.5 26,23.5 10,23.5"
        stroke="#F6F7F9"
        strokeWidth="1.65"
        fill="rgba(45, 114, 210, 0.25)"
      />
      <circle cx="18" cy="18.5" r="2.2" fill="#13C9BA" />
    </svg>
  );
}
