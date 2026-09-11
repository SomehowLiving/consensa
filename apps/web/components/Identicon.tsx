/**
 * A small deterministic avatar for a signer address — same address always
 * produces the same mark, no network call, no third-party avatar service.
 * Not decoration: it makes the three signer addresses visually distinct at
 * a glance the way a real team roster would, without fabricating photos of
 * people who don't exist.
 */
function hashToHue(address: string): number {
  let h = 0;
  for (let i = 0; i < address.length; i++) {
    h = (h * 31 + address.charCodeAt(i)) >>> 0;
  }
  return h % 360;
}

export function Identicon({ address, size = 24 }: { address: string; size?: number }) {
  const hue = hashToHue(address.toLowerCase());
  return (
    <span
      className="inline-block shrink-0 rounded-full ring-1 ring-white/10"
      style={{
        width: size,
        height: size,
        background: `conic-gradient(from ${hue}deg, hsl(${hue} 70% 55%), hsl(${(hue + 70) % 360} 70% 45%), hsl(${hue} 70% 55%))`,
      }}
      aria-hidden="true"
    />
  );
}
