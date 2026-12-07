// cspell:words clerwork
import type { ImageMetadata } from "astro";
import apparatusWide from "../../../.github/assets/images/skillwerk/apparatus/apparatus-2172x724.png";
import clerkworkWide from "../../../.github/assets/images/skillwerk/clerkwork/clerwork-2172x724.png";
import fettleOriginal from "../../../.github/assets/images/skillwerk/fettle/fettle-original.png";
import gallimaufryOriginal from "../../../.github/assets/images/skillwerk/gallimaufry/gallimaufry-original.png";
import gazetteerWide from "../../../.github/assets/images/skillwerk/gazetteer/gazetteer-2172x724.png";
import idiolectWide from "../../../.github/assets/images/skillwerk/idiolect/idiolect-2172x724.png";
import patternbookWide from "../../../.github/assets/images/skillwerk/patternbook/patternbook-2172x724.png";
import posthasteOriginal from "../../../.github/assets/images/skillwerk/posthaste/posthaste-original.png";

/*
 * Collection artwork. Each collection folder should have a 3:1 wide crop (for
 * example `apparatus-2172x724.png`) and a 4:5 portrait crop (for example
 * `apparatus-1122x1402.png`), with the subject centred. The build crops every
 * image to the exact ratio, so a correct crop passes through unchanged.
 *
 * The sized files for Fettle, Gallimaufry, and Posthaste are unusable: the
 * fettle/ files are copies of the Gallimaufry ones, and the Gallimaufry and
 * Posthaste crops repeat or stretch parts of the scene at the edges. Until new
 * crops exist, these collections use their originals, cropped at build time.
 * `position` is a sharp crop position: a side such as `top`, or `attention`.
 *
 * Import only artwork that a page renders: Astro copies every imported image
 * that is never resized into the build unchanged, several megabytes each.
 * Add a collection's portrait here when a page first uses it.
 */
export interface Artwork {
  src: ImageMetadata;
  position?: string;
}

export type Crop = "wide" | "portrait";

/** Width divided by height for each crop. */
export const cropRatio: Record<Crop, number> = { wide: 3, portrait: 4 / 5 };

const artwork: Record<Crop, Record<string, Artwork>> = {
  wide: {
    apparatus: { src: apparatusWide },
    clerkwork: { src: clerkworkWide },
    fettle: { src: fettleOriginal },
    gallimaufry: { src: gallimaufryOriginal, position: "top" },
    gazetteer: { src: gazetteerWide },
    idiolect: { src: idiolectWide },
    patternbook: { src: patternbookWide },
    posthaste: { src: posthasteOriginal },
  },
  portrait: {
    posthaste: { src: posthasteOriginal, position: "attention" },
  },
};

export function artworkFor(collection: string, crop: Crop): Artwork {
  const entry = artwork[crop][collection];
  if (!entry) throw new Error(`No ${crop} artwork for ${collection}.`);
  return entry;
}
