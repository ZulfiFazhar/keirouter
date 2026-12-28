import { cn } from "@/lib/utils";
import { BrandMark } from "./BrandMark";

// BrandLockup is the product identity: a mark followed by the display name.
// A custom logo takes the mark's place and never replaces the name. Wide logos
// keep their aspect ratio, up to four times the mark's height.
export function BrandLockup({
  name,
  logoUrl,
  size = 22,
  hideName,
  className,
  nameClassName,
}: {
  name: string;
  logoUrl?: string;
  size?: number;
  /** Mark only, e.g. a collapsed sidebar. */
  hideName?: boolean;
  className?: string;
  nameClassName?: string;
}) {
  return (
    <>
      {logoUrl ? (
        <img
          src={logoUrl}
          // Decorative when the name is written next to it.
          alt={hideName ? name : ""}
          className={cn("w-auto shrink-0 object-contain", className)}
          style={{ height: size, maxWidth: size * 4 }}
        />
      ) : (
        <BrandMark size={size} className={className} />
      )}
      {!hideName && <span className={cn("truncate font-medium text-fg", nameClassName)}>{name}</span>}
    </>
  );
}
