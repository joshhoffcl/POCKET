import Image from "next/image";
import { cn } from "@/lib/utils";
import logoOnDark from "../../../public/brand/pocket-logo-on-dark.svg";
import logo from "../../../public/brand/pocket-logo.svg";
import mark from "../../../public/brand/pocket-mark.svg";

// Imported, not linked by address: the files then have a known size, and the service worker keeps them for the offline page.
const heights = { small: 28, medium: 32, large: 40 };

type PocketLogoProps = {
  /** `default` follows the theme, `dark` is for a surface that is dark in both themes, `mark` is the symbol alone. */
  variant?: "default" | "dark" | "mark";
  size?: keyof typeof heights;
  /** In pixels, in place of `size`. The height follows. */
  width?: number;
  /** Empty when the name stands right beside it. */
  alt?: string;
  className?: string;
};

export function PocketLogo({ variant = "default", size = "medium", width, alt = "POCKET", className }: PocketLogoProps) {
  const image = (file: typeof logo, themeClass?: string) => {
    const ratio = file.width / file.height;
    const shownWidth = Math.round(width ?? heights[size] * ratio);
    return (
      <Image
        src={file}
        alt={alt}
        width={shownWidth}
        height={Math.round(shownWidth / ratio)}
        loading="eager"
        className={themeClass}
      />
    );
  };

  return (
    <span className={cn("inline-flex items-center", className)}>
      {variant === "mark" && image(mark)}
      {variant === "dark" && image(logoOnDark)}
      {variant === "default" && (
        <>
          {image(logo, "dark:hidden")}
          {image(logoOnDark, "hidden dark:block")}
        </>
      )}
    </span>
  );
}
