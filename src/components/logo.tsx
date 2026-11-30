/* eslint-disable @next/next/no-img-element -- static SVG brand mark, no optimisation needed */
/** Brand mark (public/logo.svg). Decorative: always paired with the visible "FamDocs" wordmark. */
export const Logo = ({ size = 28, className }: { size?: number; className?: string }) => (
  <img src="/logo.svg" alt="" width={size} height={size} className={className} />
);
