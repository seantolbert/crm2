import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * tailwind-merge must know the custom type scale from globals.css (@theme --text-*);
 * otherwise it treats e.g. `text-tab` as a color and drops it next to `text-primary`.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["page", "profile", "sheet", "section", "name", "body", "meta", "label", "overline", "tab", "metric"],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
