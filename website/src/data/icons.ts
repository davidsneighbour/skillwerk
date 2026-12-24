// cspell:words lucide
import BadgeCheck from "@lucide/astro/icons/badge-check";
import BookOpen from "@lucide/astro/icons/book-open";
import Briefcase from "@lucide/astro/icons/briefcase";
import Cog from "@lucide/astro/icons/cog";
import Download from "@lucide/astro/icons/download";
import Feather from "@lucide/astro/icons/feather";
import Library from "@lucide/astro/icons/library";
import LifeBuoy from "@lucide/astro/icons/life-buoy";
import MapPinned from "@lucide/astro/icons/map-pinned";
import Palette from "@lucide/astro/icons/palette";
import PenLine from "@lucide/astro/icons/pen-line";
import Plug from "@lucide/astro/icons/plug";
import Rocket from "@lucide/astro/icons/rocket";
import Send from "@lucide/astro/icons/send";
import Settings from "@lucide/astro/icons/settings";
import Shapes from "@lucide/astro/icons/shapes";
import Share2 from "@lucide/astro/icons/share-2";
import SlidersHorizontal from "@lucide/astro/icons/sliders-horizontal";
import Telescope from "@lucide/astro/icons/telescope";
import Wrench from "@lucide/astro/icons/wrench";

/** A Lucide icon component. */
export type Icon = typeof BookOpen;

/** Icons for fixed pages, by path. The same destination has the same icon in every menu. */
export const pageIcons: Record<string, Icon> = {
  "/": BookOpen,
  "/getting-started/": Download,
  "/skills/": Library,
};

/** One icon per collection, by collection ID. */
export const collectionIcons: Record<string, Icon> = {
  apparatus: Cog,
  clerkwork: Briefcase,
  fettle: Wrench,
  gallimaufry: Shapes,
  gazetteer: MapPinned,
  idiolect: Feather,
  patternbook: Palette,
  posthaste: Send,
};

/** Icons for the collection handbook guides, by `<collection>/<guide slug>`. */
export const guideIcons: Record<string, Icon> = {
  "apparatus/configuration": Settings,
  "clerkwork/configuration": Settings,
  "fettle/getting-started": Plug,
  "fettle/workflows": Telescope,
  "fettle/configuration": SlidersHorizontal,
  "gallimaufry/configuration": Settings,
  "gazetteer/configuration": Settings,
  "idiolect/configuration": Settings,
  "patternbook/configuration": Settings,
  "posthaste/getting-started": Rocket,
  "posthaste/configuration": Settings,
  "posthaste/drafting": PenLine,
  "posthaste/networks": Share2,
  "posthaste/publishing": BadgeCheck,
  "posthaste/troubleshooting": LifeBuoy,
};

/** A neutral icon for entries without their own icon. */
export const fallbackIcon: Icon = BookOpen;
