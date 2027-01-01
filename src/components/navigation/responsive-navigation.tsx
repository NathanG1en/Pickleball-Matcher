"use client";

import { IntentPrefetchLink } from "@/components/ui/intent-prefetch-link";
import { usePathname } from "next/navigation";
import {
  HomeIcon,
  UsersIcon,
  SearchIcon,
  UserIcon,
  TargetIcon,
  LogOutIcon,
  InfoIcon,
} from "@/components/ui/icons";
import { RellyMascot } from "@/components/ui/relly-mascot";
import { dispatchStartOnboardingTour } from "@/lib/onboarding/tutorial-steps";
import { useState, useRef, useEffect, useSyncExternalStore, useMemo } from "react";
import { playerLogoutAction } from "@/app/actions/player-account";
import { clearRecentGroups } from "@/lib/storage/recent-groups";
import { useRouter } from "next/navigation";
import { AvatarContent } from "@/components/players/avatar-content";
import { getAvatarBgClass } from "@/lib/domain/avatar";
import {
  clearRememberedTabPaths,
  getActiveNavTab,
  getRememberedTabPathsSnapshot,
  loadRememberedTabPaths,
  parseRememberedTabPaths,
  recordActiveTabPath,
  resetTabPath,
  resolveTabHref,
  saveRememberedTabPaths,
  subscribeRememberedTabPaths,
  TAB_URL_UPDATED_EVENT,
  type NavTabId,
} from "@/lib/navigation/tab-memory";

export interface ResponsiveNavigationProps {
  playerAccount?: {
    id?: string;
    username: string;
    name?: string;
    avatarColor?: string | null;
    avatarIcon?: string | null;
  } | null;
}

export function ResponsiveNavigation({ playerAccount }: ResponsiveNavigationProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const mobileNavRef = useRef<HTMLElement>(null);

  const rememberedPathsJson = useSyncExternalStore(
    subscribeRememberedTabPaths,
    getRememberedTabPathsSnapshot,
    () => "{}",
  );
  const rememberedPaths = useMemo(
    () => parseRememberedTabPaths(rememberedPathsJson),
    [rememberedPathsJson],
  );

  const activeTabId = getActiveNavTab(pathname, playerAccount?.username);
  const isHomeActive = activeTabId === "home";
  const isGroupsActive = activeTabId === "groups";
  const isTrainingActive = activeTabId === "training";
  const isPlayersActive = activeTabId === "players";
  const isProfileActive = activeTabId === "profile";

  const isFullscreenAuthPage =
    pathname === "/player-login" ||
    pathname === "/forgot-password" ||
    pathname === "/reset-password";

  // Persist the active tab's current subpage (and subtab query params) to sessionStorage
  useEffect(() => {
    if (!playerAccount || isFullscreenAuthPage || !activeTabId) return;
    const syncCurrentPath = () => {
      const currentFullPath = `${window.location.pathname}${window.location.search}`;
      const current = loadRememberedTabPaths();
      const next = recordActiveTabPath(current, activeTabId, currentFullPath);
      if (next !== current) {
        saveRememberedTabPaths(next);
      }
    };
    syncCurrentPath();
    window.addEventListener(TAB_URL_UPDATED_EVENT, syncCurrentPath);
    return () => {
      window.removeEventListener(TAB_URL_UPDATED_EVENT, syncCurrentPath);
    };
  }, [pathname, activeTabId, playerAccount, isFullscreenAuthPage]);

  // Close dropdown on outside click or escape
  useEffect(() => {
    if (!accountMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAccountMenuOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [accountMenuOpen]);

  // Keep --mobile-bottom-nav-height synced to the exact rendered height of the mobile bottom nav
  // so fixed session action bars sit flush above it across browsers, safe areas, and standalone PWA mode.
  useEffect(() => {
    const root = document.documentElement;
    const nav = mobileNavRef.current;
    if (!nav) {
      root.style.removeProperty("--mobile-bottom-nav-height");
      return;
    }

    const syncNavHeight = () => {
      const height = nav.getBoundingClientRect().height;
      if (height > 0) {
        root.style.setProperty("--mobile-bottom-nav-height", `${height}px`);
      } else {
        root.style.removeProperty("--mobile-bottom-nav-height");
      }
    };

    syncNavHeight();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", syncNavHeight);
      return () => {
        window.removeEventListener("resize", syncNavHeight);
        root.style.removeProperty("--mobile-bottom-nav-height");
      };
    }

    const observer = new ResizeObserver(syncNavHeight);
    observer.observe(nav);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--mobile-bottom-nav-height");
    };
  }, [playerAccount, pathname]);

  // Hide navigation on full-screen auth pages so the form stays centered without vertical overflow
  if (isFullscreenAuthPage) {
    return null;
  }

  const handleTabClick = (tabId: NavTabId) => {
    if (typeof window === "undefined") return;
    const current = loadRememberedTabPaths();
    const next =
      tabId === activeTabId
        ? resetTabPath(current, tabId)
        : recordActiveTabPath(
          current,
          activeTabId,
          `${window.location.pathname}${window.location.search}`,
        );
    if (next !== current) {
      saveRememberedTabPaths(next);
    }
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    clearRecentGroups();
    clearRememberedTabPaths();
    await playerLogoutAction();
    setAccountMenuOpen(false);
    router.replace("/");
    router.refresh();
  };

  const navItems: Array<{
    id: NavTabId;
    label: string;
    href: string;
    icon: typeof HomeIcon;
    active: boolean;
  }> = [
      {
        id: "home",
        label: "Home",
        href: resolveTabHref("home", activeTabId, rememberedPaths),
        icon: HomeIcon,
        active: isHomeActive,
      },
      {
        id: "groups",
        label: "Groups",
        href: resolveTabHref("groups", activeTabId, rememberedPaths),
        icon: UsersIcon,
        active: isGroupsActive,
      },
      {
        id: "players",
        label: "Players",
        href: resolveTabHref("players", activeTabId, rememberedPaths),
        icon: SearchIcon,
        active: isPlayersActive,
      },
      {
        id: "training",
        label: "Training",
        href: resolveTabHref("training", activeTabId, rememberedPaths),
        icon: TargetIcon,
        active: isTrainingActive,
      },
      {
        id: "profile",
        label: "Profile",
        href: resolveTabHref("profile", activeTabId, rememberedPaths),
        icon: UserIcon,
        active: isProfileActive,
      },
    ];

  return (
    <>
      {/* =========================================================================
          TOP NAVIGATION BAR (Desktop only: hidden md:block)
          - Desktop: branding on left, center nav links, right profile/login
          - Mobile: omitted to save vertical space (navigation lives in the bottom bar)
         ========================================================================= */}
      <nav
        aria-label="Site navigation"
        className="hidden md:block sticky top-0 left-0 right-0 z-40 bg-surface border-b-2 border-black"
      >
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          {/* Left: Branding */}
          <IntentPrefetchLink
            href="/"
            className="flex items-center gap-2 group transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black rounded-lg select-none [-webkit-touch-callout:none] touch-manipulation"
            aria-label="Relly Home"
          >
            <RellyMascot
              pose="peek"
              size="xs"
              hideExclamation
              playbackMode="hover"
              className="group-hover:rotate-6 transition-transform"
            />
            <span className="relly-wordmark text-2xl text-black group-hover:text-neutral-800">
              relly
            </span>
          </IntentPrefetchLink>

          {/* Center: Primary Navigation Links (only on desktop md and when signed in) */}
          {playerAccount && (
            <div
              aria-label="Desktop main navigation"
              className="hidden md:flex items-center gap-1.5 p-1 rounded-2xl bg-black/5 border border-black/10"
            >
              {navItems.slice(0, 4).map((item) => (
                <IntentPrefetchLink
                  key={item.id}
                  href={item.href}
                  data-tour={`nav-${item.id}`}
                  aria-current={item.active ? "page" : undefined}
                  onClick={() => handleTabClick(item.id)}
                  className={`px-4 py-1.5 rounded-xl text-sm font-bold transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer ${item.active
                    ? "bg-black text-accent border-2 border-black shadow-[2px_2px_0px_0px_#000]"
                    : "text-neutral-700 hover:text-black hover:bg-white/80 border-2 border-transparent"
                    }`}
                >
                  {item.label}
                </IntentPrefetchLink>
              ))}
            </div>
          )}

          {/* Right: Profile Avatar & Account Dropdown, or Sign In Button (hidden on mobile; no profile option in mobile header) */}
          <div className="hidden md:flex items-center gap-2" ref={menuRef}>
            {playerAccount ? (
              <>
                <IntentPrefetchLink
                  href={resolveTabHref("profile", activeTabId, rememberedPaths)}
                  data-tour="nav-profile"
                  aria-current={isProfileActive ? "page" : undefined}
                  aria-label={`Profile for @${playerAccount.username}`}
                  onClick={() => handleTabClick("profile")}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border-2 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer ${isProfileActive
                    ? "bg-black text-accent border-black shadow-[2px_2px_0px_0px_#000]"
                    : "bg-white hover:bg-neutral-50 text-black border-black shadow-[2px_2px_0px_0px_#000]"
                    }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full ${getAvatarBgClass(
                      playerAccount.name || playerAccount.username,
                      playerAccount.avatarColor,
                    )} border border-black flex items-center justify-center font-bold text-xs text-black shrink-0`}
                  >
                    <AvatarContent
                      name={playerAccount.name || playerAccount.username}
                      avatarIcon={playerAccount.avatarIcon}
                      iconClassName="w-3.5 h-3.5 text-black"
                      fallbackText={
                        playerAccount.username
                          ? playerAccount.username.charAt(0).toUpperCase()
                          : undefined
                      }
                    />
                  </span>
                  <span className="text-sm font-bold max-w-[120px] truncate">
                    @{playerAccount.username}
                  </span>
                </IntentPrefetchLink>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setAccountMenuOpen((prev) => !prev)}
                    aria-label="Account options menu"
                    aria-haspopup="menu"
                    aria-expanded={accountMenuOpen}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-black bg-white hover:bg-accent shadow-[2px_2px_0px_0px_#000] text-base font-black active:translate-x-0.5 active:translate-y-0.5 transition-colors cursor-pointer"
                  >
                    ···
                  </button>

                  {accountMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Account actions"
                      className="absolute right-0 top-full mt-2 w-48 rounded-2xl border-2 border-black bg-white p-2 space-y-1 z-50 dropdown-animate"
                    >
                      <IntentPrefetchLink
                        href="/players"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex items-center gap-2.5 w-full px-3 py-2 rounded-xl text-sm font-bold text-black hover:bg-neutral-100 transition-colors"
                      >
                        <UserIcon className="w-4 h-4" />
                        <span>My Profile</span>
                      </IntentPrefetchLink>
                      <IntentPrefetchLink
                        href="/setup"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex items-center gap-2.5 w-full px-3 py-2 rounded-xl text-sm font-bold text-black hover:bg-neutral-100 transition-colors"
                      >
                        <UsersIcon className="w-4 h-4" />
                        <span>Create A Group</span>
                      </IntentPrefetchLink>
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="nav-replay-tutorial-button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          dispatchStartOnboardingTour();
                        }}
                        className="flex items-center gap-2.5 w-full px-3 py-2 rounded-xl text-sm font-bold text-black hover:bg-neutral-100 transition-colors cursor-pointer"
                      >
                        <InfoIcon className="w-4 h-4" />
                        <span>Replay Tutorial</span>
                      </button>
                      <div className="border-t border-black/10 my-1" />
                      <button
                        type="button"
                        role="menuitem"
                        disabled={isLoggingOut}
                        onClick={handleLogout}
                        className="flex items-center gap-2.5 w-full px-3 py-2 rounded-xl text-sm font-bold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <LogOutIcon className="w-4 h-4 stroke-2" />
                        <span>{isLoggingOut ? "Signing out…" : "Log Out"}</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <IntentPrefetchLink
                href="/player-login"
                className="inline-flex items-center justify-center px-4 py-1.5 rounded-xl text-sm font-bold bg-accent hover:bg-accent-hover text-black border-2 border-black shadow-[2px_2px_0px_0px_#000] hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
              >
                Sign In
              </IntentPrefetchLink>
            )}
          </div>
        </div>
      </nav>

      {/* =========================================================================
          MOBILE FIXED BOTTOM NAVIGATION BAR (md:hidden)
          Instagram-inspired persistent bottom bar with 5 destinations:
          Home, Groups, Training, Players, Profile
          Rendered for signed-in players.
         ========================================================================= */}
      {Boolean(playerAccount) && (
        <nav
          ref={mobileNavRef}
          aria-label="Mobile bottom navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-surface border-t-2 border-black"
          style={{ paddingBottom: "max(0.375rem, env(safe-area-inset-bottom, 0px))" }}
        >
          <div className="grid grid-cols-5 items-center px-1.5 pt-1 standalone:pt-1.5 max-w-md mx-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <IntentPrefetchLink
                  key={item.id}
                  href={item.href}
                  data-tour={`nav-${item.id}`}
                  aria-label={item.label}
                  aria-current={item.active ? "page" : undefined}
                  onClick={() => handleTabClick(item.id)}
                  className={`flex flex-col items-center justify-center min-w-0 py-1 standalone:py-1.5 standalone:min-h-[48px] px-1 rounded-xl transition-transform duration-100 active:scale-95 select-none [-webkit-touch-callout:none] touch-manipulation ${item.active
                    ? "text-black"
                    : "text-neutral-500 hover:text-black"
                    }`}
                >
                  <span
                    className={`w-9 h-7 standalone:w-11 standalone:h-8 rounded-lg flex items-center justify-center transition-[transform,background-color,box-shadow,border-color,color,opacity] ${item.active
                      ? "bg-accent text-black border border-black shadow-[1px_1px_0px_0px_#000]"
                      : "text-neutral-500"
                      }`}
                  >
                    <Icon className="w-4 h-4 standalone:w-[18px] standalone:h-[18px] stroke-[2.2]" />
                  </span>
                  <span
                    className={`max-w-full truncate text-[11px] mt-0.5 leading-tight ${item.active ? "font-bold text-black" : "font-medium text-neutral-500"
                      }`}
                  >
                    {item.label}
                  </span>
                </IntentPrefetchLink>
              );
            })}
          </div>
        </nav>
      )}
    </>
  );
}

