"use client";

import {
  Camera,
  Check,
  Menu,
  Moon,
  Search,
  ShoppingBag,
  Sun,
  UserRound,
} from "lucide-react";
import { useTranslations, useLocale } from "next-intl";
import { signOut, useSession } from "next-auth/react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useTheme } from "next-themes";

import { LogoFull } from "@/components/brand/logo-full";
import { FeatureIcon } from "@/components/icons/feature-icons";
import { NavMotionIcon } from "@/components/icons/nav-motion-icons";
import { ServiceIcon } from "@/components/icons/service-icons";
import {
  CommandPalette,
  CommandPaletteTrigger,
  useCommandPalette,
} from "@/components/layout/command-palette";
import { useMessaging } from "@/components/providers/messaging-provider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useMounted } from "@/hooks/use-mounted";
import { useUserRoles } from "@/hooks/use-user-roles";
import { setLocale } from "@/i18n/actions";
import { routing } from "@/i18n/routing";
import { isSiteLinkActive } from "@/lib/site-nav";
import { cn } from "@/lib/utils";

const WIDE_BREAKPOINT = 1180;
// The desktop row's height: what the home page's search has to pass under
// before the header shows its own.
const HEADER_HEIGHT = 80;

// The bell and the cart drawer are only ever rendered for a signed-in
// visitor (see the conditions below), but as plain imports their code — and
// the menu and sheet machinery they bring — was in every visitor's first
// download. As separate files they are fetched only by a page that actually
// renders them. Server rendering is unchanged, so a signed-in visitor's
// header still arrives complete in the HTML.
const NotificationBell = dynamic(() =>
  import("@/components/layout/notification-bell").then(
    (module) => module.NotificationBell,
  ),
);
const CartDrawer = dynamic(() =>
  import("@/components/cart/cart-drawer").then((module) => module.CartDrawer),
);

// Keys are relative to the "nav" namespace — both WebNav and MobileNavSheet
// scope their t() with useTranslations("nav"). The "shop" entry is spliced
// out below when MARKETPLACE_ENABLED is off; authOnly entries (Prompt G7)
// are spliced out for logged-out visitors, same reasoning as hiding the
// dashboard button itself — a link into /dashboard/* isn't useful to show
// prominently to someone who isn't signed in.
// Tạo Booking now lives only in the dashboard sidebar
const NAV_LINKS = [
  { href: "/browse", labelKey: "browse" as const, alwaysVisible: true },
  { href: "/fmap", labelKey: "fmap" as const, alwaysVisible: true },
  // Photo spots (services/places.ts): listed only once one is public, the
  // same rule as the pages themselves.
  {
    href: "/dia-diem",
    labelKey: "places" as const,
    alwaysVisible: false,
    placesOnly: true,
  },
  {
    href: "/requests",
    labelKey: "booking" as const,
    alwaysVisible: true,
    authOnly: true,
  },
  { href: "/shop", labelKey: "market" as const, alwaysVisible: false },
  {
    href: "/community",
    labelKey: "community" as const,
    alwaysVisible: false,
  },
  // Not always visible: on a 768px tablet, signed in, it pushed the header
  // 6px past the screen edge (25/09 audit). The footer links it anyway.
  // Guests only in the desktop row: once Địa điểm chụp joined, a signed-in
  // visitor's row (which also has Đặt lịch F and three icons) ran up to
  // 114px off the screen at 1180, 1440 and 1536px (23/11/2026). It is for
  // people deciding whether to join; the phone menu and footer keep it.
  {
    href: "/about",
    labelKey: "introduce" as const,
    alwaysVisible: false,
    desktopGuestOnly: true,
  },
];

// A tab's motion icon, by where the tab leads (owner, 04/12/2026: the icons
// of the phone's bar and the rails, on a computer too). It sits over the
// name, as in the rails, so a tab is no wider than its name was.
const TAB_ICONS: Record<string, (className: string) => ReactNode> = {
  "/browse": (c) => <NavMotionIcon name="search" className={c} />,
  "/fmap": (c) => <FeatureIcon name="map" className={c} />,
  "/dia-diem": (c) => <FeatureIcon name="place" className={c} />,
  "/requests": (c) => <FeatureIcon name="booking" className={c} />,
  "/shop": (c) => <ServiceIcon role="CAMERA_SHOP" className={c} />,
  "/community": (c) => <FeatureIcon name="heart" className={c} />,
  "/about": (c) => <FeatureIcon name="about" className={c} />,
};

// One look for every text link in the desktop row, tabs and side calls
// alike: the page you are on is dark, the rest are quiet. The weight never
// changes (Airbnb's tabs, measured 03/12/2026: 14px medium, grey or dark),
// so the row does not shift by a pixel when the marked tab moves; a tab is
// marked by the line under it (SectionTabs).
const ROW_LINK_ACTIVE = "text-text-primary";
const ROW_LINK_IDLE = "text-text-secondary hover:text-text-primary";

// The account menu, as Airbnb lays its own out: rows run edge to edge and
// groups are parted by a short rule.
// A row's icon moves once under the mouse; its tint is mixed into the
// menu's own colour.
const MENU_ROW =
  "fg-icon-hover min-h-10 gap-3 rounded-none px-6 py-2 [--fg-icon-bg:var(--surface-raised)] [--fg-icon-stroke:3]";
const MENU_ICON = "size-[22px]";
const MENU_RULE = "mx-6 my-2";

function subscribeResize(callback: () => void) {
  window.addEventListener("resize", callback);
  return () => window.removeEventListener("resize", callback);
}

function useIsWide() {
  return useSyncExternalStore(
    subscribeResize,
    () => window.innerWidth >= WIDE_BREAKPOINT,
    () => false,
  );
}

// True once the home page's big search has gone up behind the header. Read
// from the page on each scroll, not held by an observer on the form: the
// form is replaced when the home page is opened again, and an observer left
// on the old one reports it gone at the top of the new page.
function useHomeSearchPassed(onHome: boolean) {
  const [passed, setPassed] = useState(false);
  useEffect(() => {
    if (!onHome) return;
    const read = () => {
      const form = document.getElementById("home-search");
      setPassed(
        form !== null && form.getBoundingClientRect().bottom <= HEADER_HEIGHT,
      );
    };
    const first = requestAnimationFrame(read);
    window.addEventListener("scroll", read, { passive: true });
    return () => {
      cancelAnimationFrame(first);
      window.removeEventListener("scroll", read);
      setPassed(false);
    };
  }, [onHome]);
  return onHome && passed;
}

export function WebNav({
  marketplaceEnabled,
  socialFeedEnabled,
  placesEnabled = false,
}: {
  marketplaceEnabled: boolean;
  socialFeedEnabled: boolean;
  /** At least one photo spot is public. */
  placesEnabled?: boolean;
}) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const isWide = useIsWide();
  const { data: session } = useSession();
  const { isAuthenticated, isPaid } = useUserRoles();
  const messaging = useMessaging();

  const navLinks = NAV_LINKS.filter(
    (link) =>
      (marketplaceEnabled || link.href !== "/shop") &&
      (socialFeedEnabled || link.href !== "/community") &&
      (placesEnabled || !("placesOnly" in link)) &&
      (!("authOnly" in link) || isAuthenticated) &&
      (!("desktopGuestOnly" in link) || !isAuthenticated),
  );
  const links = isWide
    ? navLinks
    : navLinks.filter((link) => link.alwaysVisible);
  const dashboardActive = isSiteLinkActive("/dashboard", pathname);
  const pricingActive = isSiteLinkActive("/pricing", pathname);
  const onHome = isSiteLinkActive("/", pathname);
  const compact = useHomeSearchPassed(onHome);

  return (
    <CommandPalette
      isAuthenticated={isAuthenticated}
      marketplaceEnabled={marketplaceEnabled}
      socialFeedEnabled={socialFeedEnabled}
    >
      <header
        className="sticky top-0 z-20 border-b border-border-subtle backdrop-blur-[14px] transition-[background-color,border-color,color] duration-[var(--fg-dur-260)] ease-fg-out"
        style={{
          background: "color-mix(in srgb, var(--bg-surface) 88%, transparent)",
        }}
      >
        {/* Desktop / tablet row (>=768px), Airbnb's header (owner,
            17/11/2026, measured again 03/12/2026): the logo on the left,
            the sections as tabs in the middle, and on the right the
            provider call, a few icons, then two round buttons - the
            account, and the menu that holds everything else, language and
            theme included. Which tabs show still collapses at 1180px. On
            the home page the tabs give way to a small search once the big
            one has scrolled away. */}
        <div className="mx-auto hidden h-[80px] max-w-[1440px] items-center gap-4 px-6 md:flex lg:px-8 xl:px-12">
          {/* The tabs sit centred in the room between the logo and the
              icons, not on the page: the right side is two to three times
              wider than the logo, so centring on the page left a wide gap
              after the logo and a narrow one before the icons, which read
              as lopsided (owner, 07/12/2026). Now both gaps are equal. */}
          <div className="flex shrink-0 items-center">
            <LogoFull className="shrink-0" />
          </div>

          <div className="grid min-w-0 flex-1 place-items-center">
            <SectionTabs links={links} pathname={pathname} away={compact} />
            {onHome ? <CompactSearch shown={compact} /> : null}
          </div>

          <div className="flex shrink-0 items-center justify-end gap-1">
            {/* Drawn like the tabs: dark only on its own pages. Always dark,
                it was the one dark word in the row wherever no tab was
                marked, and read as the selected one (owner, 02/12/2026). */}
            {isPaid ? (
              <Link
                href="/dashboard"
                aria-current={dashboardActive ? "page" : undefined}
                // From 1440px, like "become a provider" for a signed-in
                // visitor: once the Địa điểm chụp tab joined the row, a
                // provider at 1366px had the search and account buttons
                // pushed 126px off the screen (23/11/2026). The account menu
                // carries the same link.
                className={cn(
                  "focus-ring hidden rounded-full px-3 py-2.5 text-body-sm font-medium! whitespace-nowrap transition-colors duration-[var(--fg-dur-150)] hover:bg-bg-sunken min-[1440px]:inline-flex",
                  dashboardActive ? ROW_LINK_ACTIVE : ROW_LINK_IDLE,
                )}
              >
                {t("dashboard")}
              </Link>
            ) : (
              <Link
                href="/pricing"
                aria-current={pricingActive ? "page" : undefined}
                className={cn(
                  "focus-ring hidden rounded-full px-3 py-2.5 text-body-sm font-medium! whitespace-nowrap transition-colors duration-[var(--fg-dur-150)] hover:bg-bg-sunken",
                  pricingActive ? ROW_LINK_ACTIVE : ROW_LINK_IDLE,
                  // This side also holds the icons and the account pill.
                  // Shown from "lg" the row overflowed: by 36px at 1366px
                  // for a signed-in customer (who has the messages, cart
                  // and bell icons too), by up to 168px between 1180 and
                  // 1280px for everyone (measured 19/11/2026). The account
                  // menu carries the same link, so it waits for room.
                  isAuthenticated
                    ? "min-[1440px]:inline-flex"
                    : "min-[1366px]:inline-flex",
                )}
              >
                {t("becomeProvider")}
              </Link>
            )}
            {isWide && isAuthenticated ? (
              <button
                type="button"
                onClick={messaging.toggle}
                className="focus-ring fg-icon-hover relative grid size-10 place-items-center rounded-full hover:bg-bg-sunken"
                aria-label={t("messagesAria")}
              >
                <NavMotionIcon
                  name="messages"
                  className="size-6 [--fg-icon-stroke:3]"
                />
                {messaging.unreadCount > 0 ? (
                  <span className="absolute top-2 right-2 size-2 rounded-full bg-danger" />
                ) : null}
              </button>
            ) : null}
            {/* A guest had a bag here that only led to Chợ F, which is
                already a tab in this row. */}
            {isWide && marketplaceEnabled && isAuthenticated ? (
              <CartDrawer />
            ) : null}
            {isAuthenticated ? <NotificationBell /> : null}
            <CommandPaletteTrigger
              compact
              className="size-10 border-0 bg-transparent text-text-primary hover:bg-bg-sunken"
            />
            <AccountLink session={session} isAuthenticated={isAuthenticated} />
            <AccountMenu isAuthenticated={isAuthenticated} />
          </div>
        </div>

        {/* Phones (<768px, Core MVP pass 02/10/2026): logo, the cart when
          Chợ F is on, and the menu - nothing else. Search, sign-in and the
          rest live at the top of the menu, so the page's own gold button
          is the only gold on screen. */}
        <div className="flex h-[72px] items-center justify-between gap-2 px-4 md:hidden">
          <LogoFull
            size={24}
            className="min-w-0 max-[389px]:gap-2 max-[389px]:[&_span]:text-heading-md"
          />
          <div className="flex items-center gap-2">
            {marketplaceEnabled ? (
              isAuthenticated ? (
                <CartDrawer />
              ) : (
                <Link
                  href="/shop"
                  aria-label={t("market")}
                  className="focus-ring grid size-11 place-items-center rounded-full"
                >
                  <ShoppingBag className="size-5 text-text-secondary" />
                </Link>
              )
            ) : null}
            <MobileNavSheet
              session={session}
              isAuthenticated={isAuthenticated}
              marketplaceEnabled={marketplaceEnabled}
              socialFeedEnabled={socialFeedEnabled}
              placesEnabled={placesEnabled}
            />
          </div>
        </div>
      </header>
    </CommandPalette>
  );
}

// The tabs in the middle of the row. The page you are on is marked by a
// short line under its name, and the line slides to the next tab when you
// move, as Airbnb's does. Until the tabs have been measured (the page as
// the server sent it), the marked tab draws the same line itself.
function SectionTabs({
  links,
  pathname,
  away,
}: {
  links: (typeof NAV_LINKS)[number][];
  pathname: string;
  /** The compact search has taken this place. */
  away: boolean;
}) {
  const t = useTranslations("nav");
  const navRef = useRef<HTMLElement>(null);
  const measuredFor = useRef<string | null>(null);
  const [line, setLine] = useState<{
    left: number;
    width: number;
    slide: boolean;
  } | null>(null);
  const activeHref =
    links.find((link) => isSiteLinkActive(link.href, pathname))?.href ?? null;

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    // Runs once on being set up, then whenever the row changes width: more
    // tabs at 1180px, another language, the font arriving.
    const observer = new ResizeObserver(() => {
      const label = nav.querySelector<HTMLElement>(
        '[aria-current="page"] [data-tab-label]',
      );
      if (!label) {
        measuredFor.current = null;
        setLine(null);
        return;
      }
      const row = nav.getBoundingClientRect();
      const box = label.getBoundingClientRect();
      // Only a move from one tab to another slides. A window being resized
      // must not send the line travelling.
      const slide =
        measuredFor.current !== null && measuredFor.current !== activeHref;
      measuredFor.current = activeHref;
      setLine({ left: box.left - row.left, width: box.width, slide });
    });
    observer.observe(nav);
    return () => observer.disconnect();
  }, [activeHref]);

  return (
    <nav
      ref={navRef}
      aria-label={t("sectionsLabel")}
      inert={away}
      className={cn(
        "relative col-start-1 row-start-1 flex items-center gap-1 transition-[opacity,translate] duration-[var(--fg-dur-320)] ease-fg-out motion-reduce:transition-none",
        away && "pointer-events-none -translate-y-3 opacity-0",
      )}
    >
      {links.map((link) => {
        const isActive = isSiteLinkActive(link.href, pathname);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              // Tighter below 1366px: with every section switched on
              // the row was wider than a 1180-1280px window and the
              // page scrolled sideways (measured 19/11/2026).
              "group/tab focus-ring fg-icon-hover flex flex-col items-center gap-0.5 rounded-[var(--fg-radius-md)] px-3 pt-1 pb-3 text-body-sm font-medium! whitespace-nowrap transition-colors duration-[var(--fg-dur-150)] min-[1366px]:px-4",
              isActive ? cn("fg-icon-on", ROW_LINK_ACTIVE) : ROW_LINK_IDLE,
            )}
          >
            {TAB_ICONS[link.href]?.(
              cn(
                "size-7 transition-opacity duration-[var(--fg-dur-150)]",
                !isActive && "opacity-70 group-hover/tab:opacity-100",
              ),
            )}
            <span
              data-tab-label
              className={cn(
                "relative",
                isActive &&
                  line === null &&
                  "after:absolute after:inset-x-0 after:-bottom-1.5 after:h-0.5 after:rounded-full after:bg-text-primary",
              )}
            >
              {t(link.labelKey)}
            </span>
          </Link>
        );
      })}
      {line !== null && activeHref !== null ? (
        <span
          aria-hidden
          // Where the marked tab is, as measured: two numbers, handed to
          // the classes as variables.
          style={
            {
              "--tab-x": `${line.left}px`,
              "--tab-w": `${line.width}px`,
            } as CSSProperties
          }
          className={cn(
            "pointer-events-none absolute bottom-1 left-0 h-0.5 w-(--tab-w) translate-x-(--tab-x) rounded-full bg-text-primary",
            // The design system's curve for a thing that changes place.
            line.slide &&
              "transition-[translate,width] duration-[var(--fg-dur-320)] ease-fg-in-out motion-reduce:transition-none",
          )}
        />
      ) : null}
    </nav>
  );
}

// The home page's search, small, in the header once the big one has
// scrolled away (Airbnb does the same with its own). It is a way back, not
// a second form: a press returns to the top and puts the cursor in the big
// search.
function CompactSearch({ shown }: { shown: boolean }) {
  const t = useTranslations("nav");

  const open = () => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
    document
      .querySelector<HTMLElement>("#home-search input, #home-search button")
      ?.focus({ preventScroll: true });
  };

  const part = "truncate px-4";
  const rule = "h-6 w-px shrink-0 bg-border-subtle";

  return (
    <button
      type="button"
      onClick={open}
      inert={!shown}
      className={cn(
        "focus-ring col-start-1 row-start-1 flex h-12 max-w-full items-center rounded-full border border-border-subtle bg-bg-surface pr-2 pl-2 text-body-sm font-medium! text-text-primary shadow-[var(--shadow-md)] transition-[opacity,translate,box-shadow] duration-[var(--fg-dur-320)] ease-fg-out hover:shadow-[var(--shadow-lg)] motion-reduce:transition-none",
        !shown && "pointer-events-none translate-y-3 opacity-0",
      )}
    >
      <span className="sr-only">{t("compactSearch.label")}: </span>
      <span className={part}>{t("compactSearch.where")}</span>
      <span aria-hidden className={cn(rule, "max-lg:hidden")} />
      <span className={cn(part, "max-lg:hidden")}>
        {t("compactSearch.when")}
      </span>
      <span aria-hidden className={rule} />
      <span className={part}>{t("compactSearch.service")}</span>
      <span
        aria-hidden
        className="grid size-8 shrink-0 place-items-center rounded-full bg-gold-400 text-white"
      >
        <Search className="size-3.5" />
      </span>
    </button>
  );
}

// Airbnb's pair of round buttons at the end of the row. This first one is
// the account itself: the dashboard once signed in, the sign-in page before.
function AccountLink({
  session,
  isAuthenticated,
}: {
  session: ReturnType<typeof useSession>["data"];
  isAuthenticated: boolean;
}) {
  const t = useTranslations("nav");

  return (
    <Link
      href={isAuthenticated ? "/dashboard" : "/login"}
      aria-label={t(isAuthenticated ? "account" : "signInOrUp")}
      title={t(isAuthenticated ? "account" : "signInOrUp")}
      className="focus-ring ml-1 grid size-10 shrink-0 place-items-center rounded-full bg-bg-sunken text-text-primary transition-transform duration-[var(--fg-dur-150)] ease-fg-out active:scale-95 motion-reduce:active:scale-100"
    >
      {isAuthenticated ? (
        <Avatar className="size-10">
          {session?.user?.avatar ? (
            <AvatarImage
              src={session.user.avatar}
              alt={session.user.name ?? ""}
            />
          ) : null}
          <AvatarFallback className="bg-text-secondary text-bg-page">
            {session?.user?.name?.[0]?.toUpperCase() ?? "?"}
          </AvatarFallback>
        </Avatar>
      ) : (
        <UserRound aria-hidden className="size-5" />
      )}
    </Link>
  );
}

// The second round button: the menu. Everything that is not a section of
// the site lives here, in Airbnb's order - what you came back for first
// (bookings, messages, saved), then the account and its settings, language
// and theme and help, the call to become a provider, and signing out last.
function AccountMenu({ isAuthenticated }: { isAuthenticated: boolean }) {
  const t = useTranslations("nav");
  const { isPaid } = useUserRoles();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("accountMenu")}
        className="focus-ring grid size-10 shrink-0 place-items-center rounded-full bg-bg-sunken text-text-primary transition-[transform,box-shadow] duration-[var(--fg-dur-150)] ease-fg-out active:scale-95 data-popup-open:shadow-[var(--shadow-md)] motion-reduce:active:scale-100"
      >
        <Menu aria-hidden className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="min-w-[17rem] rounded-[var(--fg-radius-md)] px-0 py-2"
      >
        {isAuthenticated ? (
          <>
            <DropdownMenuItem
              className={MENU_ROW}
              render={<Link href="/dashboard/bookings" />}
            >
              <FeatureIcon name="calendar" className={MENU_ICON} />
              {t("myBookings")}
            </DropdownMenuItem>
            <DropdownMenuItem
              className={MENU_ROW}
              render={<Link href="/dashboard/messages" />}
            >
              <NavMotionIcon name="messages" className={MENU_ICON} />
              {t("messages")}
            </DropdownMenuItem>
            <DropdownMenuItem
              className={MENU_ROW}
              render={<Link href="/saved" />}
            >
              <NavMotionIcon name="saved" className={MENU_ICON} />
              {t("saved")}
            </DropdownMenuItem>
            <DropdownMenuItem
              className={MENU_ROW}
              render={<Link href="/moodboard" />}
            >
              <FeatureIcon name="board" className={MENU_ICON} />
              {t("moodboard")}
            </DropdownMenuItem>
            {/* Providers had no way to see the page customers see. */}
            {isPaid ? (
              <DropdownMenuItem
                className={MENU_ROW}
                render={<Link href="/profile/me" />}
              >
                <NavMotionIcon name="account" className={MENU_ICON} />
                {t("viewPublicProfile")}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuSeparator className={MENU_RULE} />
            <DropdownMenuItem
              className={MENU_ROW}
              render={<Link href="/dashboard" />}
            >
              <ServiceIcon role={null} className={MENU_ICON} />
              {t("dashboard")}
            </DropdownMenuItem>
            <DropdownMenuItem
              className={MENU_ROW}
              render={<Link href="/dashboard/settings" />}
            >
              <FeatureIcon name="settings" className={MENU_ICON} />
              {t("settings")}
            </DropdownMenuItem>
            {/* Same rule as the settings tabs and the menu's plan card: a
                customer has no plan (CUSTOMER is free), so "Thanh toán" led
                them to a page about provider plans with no tab marked. */}
            {isPaid ? (
              <DropdownMenuItem
                className={MENU_ROW}
                render={<Link href="/dashboard/settings/billing" />}
              >
                <FeatureIcon name="card" className={MENU_ICON} />
                {t("billing")}
              </DropdownMenuItem>
            ) : null}
            <LanguageAndTheme />
            <DropdownMenuItem
              className={MENU_ROW}
              render={<Link href="/help" />}
            >
              <FeatureIcon name="help" className={MENU_ICON} />
              {t("help")}
            </DropdownMenuItem>
            <DropdownMenuSeparator className={MENU_RULE} />
            {isPaid ? null : (
              <>
                <BecomeProviderRow />
                <DropdownMenuSeparator className={MENU_RULE} />
              </>
            )}
            <DropdownMenuItem
              className={MENU_ROW}
              variant="destructive"
              onClick={() => signOut({ callbackUrl: "/" })}
            >
              {t("signout")}
            </DropdownMenuItem>
          </>
        ) : (
          <>
            <LanguageAndTheme />
            <DropdownMenuItem
              className={MENU_ROW}
              render={<Link href="/help" />}
            >
              <FeatureIcon name="help" className={MENU_ICON} />
              {t("help")}
            </DropdownMenuItem>
            <DropdownMenuSeparator className={MENU_RULE} />
            <BecomeProviderRow />
            <DropdownMenuSeparator className={MENU_RULE} />
            <DropdownMenuItem
              className={MENU_ROW}
              render={<Link href="/about" />}
            >
              {t("introduce")}
            </DropdownMenuItem>
            <DropdownMenuSeparator className={MENU_RULE} />
            <DropdownMenuItem
              className={cn(MENU_ROW, "font-semibold!")}
              render={<Link href="/login" />}
            >
              {t("signin")}
            </DropdownMenuItem>
            <DropdownMenuItem
              className={MENU_ROW}
              render={<Link href="/register" />}
            >
              {t("register")}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// The one row of the menu that is an invitation: a title, a line saying
// what it gets you, and a small picture, as Airbnb's "become a host" row.
function BecomeProviderRow() {
  const t = useTranslations("nav");

  return (
    <DropdownMenuItem
      className={cn(MENU_ROW, "py-3")}
      render={<Link href="/pricing" />}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-semibold! text-text-primary">
          {t("becomeProvider")}
        </span>
        <span className="text-meta font-normal! text-text-secondary">
          {t("becomeProviderHint")}
        </span>
      </span>
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-full bg-gold-50 text-gold-600 dark:bg-gold-900/40 dark:text-gold-300"
      >
        <Camera className="size-5" />
      </span>
    </DropdownMenuItem>
  );
}

// Language and the light/dark switch: one row of the account menu that
// opens a small second menu, where Airbnb keeps language and currency. It
// used to be a globe of its own in the header.
function LanguageAndTheme() {
  const t = useTranslations("nav");
  const ts = useTranslations("sharedComponents.webNav");
  const locale = useLocale();
  const router = useRouter();
  const [, startTransition] = useTransition();
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useMounted();
  const isDark = mounted && resolvedTheme === "dark";

  const pickLocale = (next: (typeof routing.locales)[number]) => {
    if (next === locale) return;
    startTransition(async () => {
      await setLocale(next);
      router.refresh();
    });
  };

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger className={MENU_ROW}>
        <FeatureIcon name="globe" className={MENU_ICON} />
        {t("languageAndTheme")}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="min-w-52">
        {routing.locales.map((code) => (
          <DropdownMenuItem
            key={code}
            onClick={() => pickLocale(code)}
            className={code === locale ? "font-semibold!" : undefined}
          >
            {t(`language.${code}`)}
            {code === locale ? (
              <Check aria-hidden className="ml-auto size-4" />
            ) : null}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => setTheme(isDark ? "light" : "dark")}>
          {isDark ? (
            <Sun aria-hidden className="size-4" />
          ) : (
            <Moon aria-hidden className="size-4" />
          )}
          {isDark ? ts("lightMode") : ts("darkMode")}
        </DropdownMenuItem>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

function MobileNavSheet({
  session,
  isAuthenticated,
  marketplaceEnabled,
  socialFeedEnabled,
  placesEnabled,
}: {
  session: ReturnType<typeof useSession>["data"];
  isAuthenticated: boolean;
  marketplaceEnabled: boolean;
  socialFeedEnabled: boolean;
  placesEnabled: boolean;
}) {
  const t = useTranslations("nav");
  const ts = useTranslations("sharedComponents.webNav");
  const tp = useTranslations("sharedComponents.commandPalette");
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const messaging = useMessaging();
  const palette = useCommandPalette();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const { isPaid } = useUserRoles();
  const pricingActive = isSiteLinkActive("/pricing", pathname);
  const navLinks = NAV_LINKS.filter(
    (link) =>
      (marketplaceEnabled || link.href !== "/shop") &&
      (socialFeedEnabled || link.href !== "/community") &&
      (placesEnabled || !("placesOnly" in link)) &&
      (!("authOnly" in link) || isAuthenticated),
  );

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={
          <Button
            ref={menuButtonRef}
            variant="ghost"
            size="icon"
            className="size-11"
          >
            <Menu className="size-5" />
            <span className="sr-only">{ts("openNavigation")}</span>
          </Button>
        }
      />
      <SheetContent side="right" className="w-3/4 sm:max-w-xs">
        <SheetHeader className="sr-only">
          <SheetTitle>{ts("navigationTitle")}</SheetTitle>
          <SheetDescription>{ts("navigationDescription")}</SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-2 px-4 pt-14">
          {palette ? (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                palette.openPalette(menuButtonRef.current);
              }}
              className="focus-ring flex min-h-11 items-center gap-2.5 rounded-full border border-border-default bg-bg-surface px-4 text-left text-body-md text-text-secondary"
            >
              <Search aria-hidden className="size-4 shrink-0" />
              {tp("triggerLabel")}
            </button>
          ) : null}
          {isAuthenticated ? (
            <Button
              variant="primary"
              size="lg"
              nativeButton={false}
              onClick={() => setOpen(false)}
              render={<Link href="/dashboard" />}
            >
              {t("dashboard")}
            </Button>
          ) : (
            <Button
              variant="primary"
              size="lg"
              nativeButton={false}
              className="w-full"
              onClick={() => setOpen(false)}
              render={<Link href="/login" />}
            >
              {t("authCta")}
            </Button>
          )}
        </div>

        <nav className="flex flex-col gap-1 p-4">
          {navLinks.map((link) => {
            const isActive = isSiteLinkActive(link.href, pathname);
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "focus-ring flex min-h-11 items-center rounded-[var(--fg-radius-sm)] px-3 text-body-md font-semibold!",
                  isActive ? "text-text-primary" : "text-text-secondary",
                )}
              >
                {t(link.labelKey)}
              </Link>
            );
          })}
          <Link
            href="/pricing"
            onClick={() => setOpen(false)}
            aria-current={pricingActive ? "page" : undefined}
            className={cn(
              "focus-ring flex min-h-11 items-center rounded-[var(--fg-radius-sm)] px-3 text-body-md font-semibold!",
              pricingActive ? "text-text-primary" : "text-text-secondary",
            )}
          >
            {t("providers")}
          </Link>
        </nav>

        <div className="flex items-center gap-3 border-t border-border-subtle px-4 py-4">
          <ThemeToggle className="size-11" />
          <LangToggle className="[&_button]:min-h-11" />
        </div>

        {isAuthenticated && session?.user ? (
          <div className="flex flex-col gap-1 border-t border-border-subtle px-4 py-4">
            <div className="flex items-center gap-2.5 pb-3">
              <Avatar className="size-[34px]">
                {session.user.avatar ? (
                  <AvatarImage
                    src={session.user.avatar}
                    alt={session.user.name ?? ""}
                  />
                ) : null}
                <AvatarFallback>
                  {session.user.name?.[0]?.toUpperCase() ?? "?"}
                </AvatarFallback>
              </Avatar>
              <span className="text-body-sm text-text-secondary">
                {session.user.name}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                messaging.toggle();
              }}
              className="focus-ring flex min-h-11 items-center gap-2 rounded-[var(--fg-radius-sm)] px-3 text-left text-body-md font-semibold! text-text-secondary"
            >
              {t("messages")}
              {messaging.unreadCount > 0 ? (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-sm font-bold text-text-on-brand">
                  {messaging.unreadCount}
                </span>
              ) : null}
            </button>
            {isPaid ? (
              <Link
                href="/profile/me"
                onClick={() => setOpen(false)}
                className="focus-ring flex min-h-11 items-center rounded-[var(--fg-radius-sm)] px-3 text-body-md font-semibold! text-text-secondary"
              >
                {t("viewPublicProfile")}
              </Link>
            ) : null}
            <Link
              href="/dashboard/notifications"
              onClick={() => setOpen(false)}
              className="focus-ring flex min-h-11 items-center rounded-[var(--fg-radius-sm)] px-3 text-body-md font-semibold! text-text-secondary"
            >
              {ts("notifications")}
            </Link>
            <Link
              href="/dashboard/settings"
              onClick={() => setOpen(false)}
              className="focus-ring flex min-h-11 items-center rounded-[var(--fg-radius-sm)] px-3 text-body-md font-semibold! text-text-secondary"
            >
              {t("settings")}
            </Link>
            {isPaid ? (
              <Link
                href="/dashboard/settings/billing"
                onClick={() => setOpen(false)}
                className="focus-ring flex min-h-11 items-center rounded-[var(--fg-radius-sm)] px-3 text-body-md font-semibold! text-text-secondary"
              >
                {t("billing")}
              </Link>
            ) : null}
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/" })}
              className="focus-ring flex min-h-11 items-center rounded-[var(--fg-radius-sm)] px-3 text-left text-body-md font-semibold! text-danger"
            >
              {t("signout")}
            </button>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function ThemeToggle({ className }: { className?: string }) {
  const ts = useTranslations("sharedComponents.webNav");
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useMounted();
  const isDark = mounted && resolvedTheme === "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className={cn(
        "flex size-9 items-center justify-center rounded-full border border-border-subtle bg-bg-surface transition-colors duration-150",
        className,
      )}
      aria-label={ts("toggleTheme")}
    >
      {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  );
}

function LangToggle({ className }: { className?: string }) {
  const locale = useLocale();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handleSelect = (nextLocale: (typeof routing.locales)[number]) => {
    if (nextLocale === locale) return;
    startTransition(async () => {
      await setLocale(nextLocale);
      router.refresh();
    });
  };

  return (
    <div
      className={cn(
        "inline-flex overflow-hidden rounded-full border border-border-subtle bg-bg-surface",
        className,
      )}
    >
      {routing.locales.map((code) => (
        <button
          key={code}
          type="button"
          disabled={isPending}
          onClick={() => handleSelect(code)}
          className={cn(
            "px-3 py-[7px] text-body-sm font-bold! transition-colors duration-150 disabled:opacity-50",
            locale === code
              ? "bg-brand-primary text-text-on-brand"
              : "text-text-secondary",
          )}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
