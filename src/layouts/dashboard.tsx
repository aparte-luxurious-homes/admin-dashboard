"use client";

import { MESSAGES } from "@/src/lib/messages";
import Image from "next/image";
import { BellIcon, SettingsIcon } from "@/components/icons";
import { NAV_LINKS } from "../lib/routes/nav_links";
import SideNav from "../components/sidenav";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { PAGE_ROUTES } from "../lib/routes/page_routes";
import { useAuth } from "../hooks/useAuth";
import { useState, useEffect, useMemo } from "react";
import { IoMenu, IoClose } from "react-icons/io5";
import Cookies from "js-cookie";
import { toast } from "react-hot-toast";
import { useDispatch, useSelector } from "react-redux";
import { setAgentNetworkRole } from "../lib/slices/authSlice";
import { Icon } from "@iconify/react/dist/iconify.js";
import Loader from "../components/loader";
import AutoBreadcrumb from "../components/breadcrumb/AutoBreadcrumb";
import axiosRequest from "../lib/api";
import { API_ROUTES } from "../lib/routes/endpoints";
import { AgentNetworkRole, UserRole } from "../lib/enums";
import { RootState } from "../lib/store";
import { GetGatewayBalances } from "../lib/request-handlers/integrationsMgt";
import { useNetworkEnabled } from "../lib/request-handlers/platformMgt";
import { GetTeamStanding } from "../lib/request-handlers/teamMgt";
import { ANALYTICS_CONFIGURED, clearConsent } from "../lib/analytics";
import { MobileMenuContext } from "../contexts/MobileMenuContext";
import BottomNav from "../components/mobile/BottomNav";
import {
  RECEPTIONIST_PERMISSIONS,
  deskCan,
  effectiveRole,
  receptionistOf,
  syncReceptionistMode,
} from "../lib/receptionist";

/**
 * What a receptionist's sidebar keeps of their owner's (api-v1
 * services/receptionists). Sections not listed are the owner's own business:
 * wallet, transactions, reviews, disputes, the Aparte Link, receptionists.
 * `null` keeps every child; a list keeps only those children.
 */
const DESK_SECTIONS: Record<string, string[] | null> = {
  "": null,
  "properties-management": ["all-properties"],
  "booking-management": ["bookings", "requests"],
  reports: ["statements"],
  "my-requests": null,
  settings: null,
};

/** Paths a receptionist may open by URL; everything else bounces home. */
const deskAllowedPaths = (user: any): string[] => [
  PAGE_ROUTES.dashboard.propertyManagement.allProperties.base,
  "/property-management",
  PAGE_ROUTES.dashboard.bookingManagement.bookings.base,
  PAGE_ROUTES.dashboard.bookingManagement.bookingRequests.base,
  PAGE_ROUTES.dashboard.receptionists.myRequests,
  PAGE_ROUTES.dashboard.settings.base,
  ...(deskCan(user, RECEPTIONIST_PERMISSIONS.viewEarnings) ? [PAGE_ROUTES.dashboard.reports.statements] : []),
];

const TIER_CONFIG = {
  BRONZE: {
    label: "Bronze",
    color: "text-amber-700",
    bg: "bg-amber-50",
    border: "border-amber-300",
    icon: "solar:medal-ribbons-star-bold-duotone",
  },
  SILVER: {
    label: "Silver",
    color: "text-slate-600",
    bg: "bg-slate-100",
    border: "border-slate-300",
    icon: "solar:medal-ribbons-star-bold-duotone",
  },
  GOLD: {
    label: "Gold",
    color: "text-yellow-600",
    bg: "bg-yellow-50",
    border: "border-yellow-300",
    icon: "solar:medal-ribbons-star-bold-duotone",
  },
} as const;

export default function Dashboard({ children }: { children: React.ReactNode }) {
  const { user, isFetching } = useAuth();
  const dispatch = useDispatch();
  const router = useRouter();
  const currentRoute = usePathname();
  // A receptionist sees their owner's screens (src/lib/receptionist.ts).
  const navRole = effectiveRole(user) as UserRole;
  const desk = receptionistOf(user);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const firstLetter = user?.email ? user.email.charAt(0).toUpperCase() : "?";
  const isAdmin =
    user?.role === UserRole.ADMIN ||
    user?.role === UserRole.SUPER_ADMIN ||
    user?.role === UserRole.OPERATIONS_ADMIN ||
    user?.role === UserRole.ANALYST;
  const { data: gatewayData, isLoading: gatewayLoading } =
    GetGatewayBalances(isAdmin);

  const [agentTier, setAgentTier] = useState<
    "BRONZE" | "SILVER" | "GOLD" | null
  >(null);
  const agentNetworkRole = useSelector(
    (state: RootState) => state.auth.agentNetworkRole,
  );
  // Platform kill switch. Off means the whole feature is inert: no nav, no tier
  // badge, and no probes to /network/* (which answer 503 anyway).
  const { networkEnabled } = useNetworkEnabled();

  useEffect(() => {
    if (user?.role !== UserRole.AGENT) return;
    if (!networkEnabled) {
      // Clear anything a previous session cached, so the badge and the
      // zone-manager nav widening cannot survive the switch being turned off.
      setAgentTier(null);
      dispatch(setAgentNetworkRole(null));
      Cookies.remove("networkRole");
      return;
    }

    // Restore from cookie immediately so nav doesn't flicker
    const cookieRole = Cookies.get("networkRole");
    if (
      cookieRole === AgentNetworkRole.AREA_MANAGER ||
      cookieRole === AgentNetworkRole.REGIONAL_LEAD
    ) {
      dispatch(setAgentNetworkRole(cookieRole as AgentNetworkRole));
    }

    Promise.allSettled([
      axiosRequest.get(API_ROUTES.network.me),
      axiosRequest.get(API_ROUTES.network.zoneMe),
    ])
      .then(([tierRes, zoneRes]) => {
        if (tierRes.status === "fulfilled") {
          const tier = tierRes.value?.data?.data?.current_tier;
          if (tier) setAgentTier(tier);
        }
        if (zoneRes.status === "fulfilled") {
          const assignment = zoneRes.value?.data?.data?.assignment;
          const role = assignment?.role as AgentNetworkRole | undefined;
          // Status matters as much as role: an ENDED assignment still carries
          // `role: AREA_MANAGER`, and reading the role alone is what kept the
          // zone navigation alive for former managers. Checked here as well as
          // server-side so a stale deployment of either half cannot resurrect it.
          const isActive =
            !assignment?.status || assignment.status === "ACTIVE";
          const resolved =
            isActive &&
            (role === AgentNetworkRole.AREA_MANAGER ||
              role === AgentNetworkRole.REGIONAL_LEAD)
              ? role
              : null;
          dispatch(setAgentNetworkRole(resolved));
          if (resolved) {
            Cookies.set("networkRole", resolved, { expires: 1 });
          } else {
            Cookies.remove("networkRole");
          }
        } else {
          // Fail closed. Without this the optimistic cookie restore above stands
          // unchallenged whenever the zone call errors, so a stale or foreign
          // cookie keeps granting zone navigation for its full day of life. A
          // real lead loses the links until the next successful call, which is
          // the safer way to be wrong.
          dispatch(setAgentNetworkRole(null));
          Cookies.remove("networkRole");
        }
      })
      .catch(() => {});
  }, [user?.role, dispatch, networkEnabled]);

  // Team lead: a Silver / Gold agent with mentees. Asked of the server on
  // every load; the Team section is hidden until it says yes.
  const { data: teamStanding, isFetched: teamStandingFetched } = GetTeamStanding(
    user?.role as UserRole | undefined,
    networkEnabled,
  );
  const isTeamLead = networkEnabled && Boolean(teamStanding?.is_team_lead);

  const isZoneManager =
    networkEnabled &&
    (agentNetworkRole === AgentNetworkRole.AREA_MANAGER ||
      agentNetworkRole === AgentNetworkRole.REGIONAL_LEAD);

  // Agent nav children that only make sense with an ACTIVE zone assignment.
  // A plain agent has no zone, so these would render as links to an empty
  // roster and a list of somebody else's assignments.
  const ZONE_LEAD_ONLY_SEGMENTS = ["zone-members", "zone-assignments"];

  const effectiveNavLinks = useMemo(() => {
    // Both "Network" (agent) and "Network Management" (admin) sections share
    // the `network` pathName, so one filter removes the feature from every
    // role's sidebar. It also drives the route guard below, which bounces any
    // path with no nav entry the current role is allowed to see.
    const byFeature = (networkEnabled
      ? NAV_LINKS
      : NAV_LINKS.filter((link) => link.pathName !== "network")
    ).filter((link) => link.pathName !== "team" || isTeamLead);
    if (desk) {
      // A receptionist: the owner's front-desk sections only, trimmed to
      // what the owner switched on.
      return byFeature
        .filter((link) => link.audience !== "owner" && link.pathName in DESK_SECTIONS)
        .filter((link) => link.pathName !== "reports" || deskCan(user, RECEPTIONIST_PERMISSIONS.viewEarnings))
        .map((link) => {
          const keep = DESK_SECTIONS[link.pathName];
          if (!keep || !link.children) return link;
          return {
            ...link,
            children: link.children.filter(
              (child) =>
                keep.includes(child.pathName) &&
                (child.pathName !== "requests" ||
                  deskCan(user, RECEPTIONIST_PERMISSIONS.respondToRequests)),
            ),
          };
        });
    }
    const base = byFeature.filter((link) => link.audience !== "receptionist");
    // Agents only. The admin "Network Management" section shares the `network`
    // pathName and carries its own Zone Assignments child, and isZoneManager is
    // false for staff (it is derived from an agent's zone standing) — so
    // filtering on pathName alone would strip that link from every admin.
    if (user?.role === UserRole.AGENT && !isZoneManager) {
      // Strip the zone-only children rather than the whole Network section:
      // Events, Actions and Mentorship stay, since every agent has those.
      return base.map((link) => {
        if (link.pathName !== "network" || !link.children) return link;
        return {
          ...link,
          children: link.children.filter(
            (child) => !ZONE_LEAD_ONLY_SEGMENTS.includes(child.pathName),
          ),
        };
      });
    }
    if (!isZoneManager) return base;
    return base.map((link) => {
      if (link.pathName !== "booking-management") return link;
      return {
        ...link,
        children: link.children?.map((child) =>
          child.pathName === "booking-disputes"
            ? { ...child, allow: [...child.allow, UserRole.AGENT] }
            : child,
        ),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isZoneManager, isTeamLead, networkEnabled, user?.role, desk?.id, desk?.permissions?.join(",")]);

  // Handle click to navigate
  const handleClick = () => {
    router.push(`/settings`);
  };

  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  // Check authentication on mount
  useEffect(() => {
    const token = Cookies.get("token");

    // console.log('[Dashboard] Auth check:', {
    //   hasToken: !!token,
    //   hasUser: !!user,
    //   userId: user?.id,
    //   isFetching
    // });

    // If no token and no user in Redux, redirect to login
    if (!token && !user) {
      // console.log('[Dashboard] No token and no user - redirecting to login');
      router.replace(PAGE_ROUTES.auth.login);
      return;
    }

    // If we have user data (either from Redux persistence or fresh fetch), show dashboard
    if (user && user.id) {
      // console.log('[Dashboard] User authenticated:', user.email);
      setIsCheckingAuth(false);
      return;
    }

    // If we have a token but no user, wait briefly for fetch to complete
    if (token && !user) {
      if (isFetching) {
        // console.log('[Dashboard] Token exists, fetching user...');
        setIsCheckingAuth(true);
      } else {
        // console.log('[Dashboard] Token exists but no user and not fetching - might be invalid token');
        // Give it a moment for query to start
        const timeout = setTimeout(() => {
          // Re-check token and user after timeout
          const currentToken = Cookies.get("token");
          const currentUser = user;

          if (currentToken && !currentUser) {
            // console.log('[Dashboard] Token appears invalid after waiting, removing and redirecting');
            Cookies.remove("token");
            router.replace(PAGE_ROUTES.auth.login);
          }
        }, 2000); // Wait 2 seconds for profile fetch

        return () => clearTimeout(timeout);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, isFetching, router]);

  const mobileMenuCtx = useMemo(
    () => ({
      isOpen: isMobileMenuOpen,
      open: () => setIsMobileMenuOpen(true),
      close: () => setIsMobileMenuOpen(false),
    }),
    [isMobileMenuOpen],
  );

  // Route-level RBAC: if the current path matches a NAV_LINK entry whose `allow`
  // list excludes the current user's role, kick them back to the dashboard root.
  // Covers direct URL access (sidebar filtering alone doesn't stop /transactions/withdrawals
  // from rendering for an OWNER who types the URL).
  //
  // Some routes (e.g. /network/configs/actions) appear under more than one nav
  // section with different `allow` lists (an agent-facing entry and an
  // admin-facing one). Gather every entry matching the current path before
  // deciding, so access is granted if ANY of them allows the role — otherwise
  // whichever entry happens to come first in NAV_LINKS wins even when a later
  // entry would have permitted the current user.
  useEffect(() => {
    if (!user || !currentRoute) return;

    // Feature switch first. Filtering the nav removes the links but leaves the
    // routes reachable by URL, and the loop below only bounces paths that match
    // a nav entry the role may NOT see — a path matching nothing falls through.
    // The Team section exists only for team leads. Wait for the answer before
    // bouncing, so a team lead opening a /team link directly is not sent away
    // while it loads. The API refuses non-leads regardless.
    if (
      (currentRoute === "/team" || currentRoute.startsWith("/team/")) &&
      (user.role !== UserRole.AGENT || !networkEnabled || (teamStandingFetched && !isTeamLead))
    ) {
      toast.error(MESSAGES.MSG_YOU_DON_T_HAVE_ACCESS_TO_THAT_PAGE);
      router.replace(PAGE_ROUTES.dashboard.base);
      return;
    }

    if (!networkEnabled && currentRoute.startsWith("/network")) {
      toast.error(MESSAGES.MSG_THE_AGENT_NETWORK_FEATURE_IS_CURRENTLY_D);
      router.replace(PAGE_ROUTES.dashboard.base);
      return;
    }

    // A receptionist may open only their front-desk pages. The nav check
    // below cannot catch the rest (a path with no nav entry falls through),
    // and the API refuses them anyway; this saves the broken page.
    if (desk && currentRoute !== PAGE_ROUTES.dashboard.base) {
      const allowed = deskAllowedPaths(user).some((p) => currentRoute.startsWith(p));
      if (!allowed) {
        toast.error(MESSAGES.MSG_YOU_DON_T_HAVE_ACCESS_TO_THAT_PAGE);
        router.replace(PAGE_ROUTES.dashboard.base);
        return;
      }
    }

    const role = navRole;
    const matchingAllowLists: UserRole[][] = [];
    for (const link of effectiveNavLinks) {
      // Skip nav sections the current role cannot see — prevents a shared child
      // link (e.g. /network/mentorship in both "Network" and "Network Management")
      // from incorrectly blocking a role that is allowed by one section but not the other.
      if (!link.allow.includes(role)) continue;

      if (link.children && link.children.length > 0) {
        for (const child of link.children) {
          if (child.link !== "#" && currentRoute.startsWith(child.link)) {
            matchingAllowLists.push(child.allow);
          }
        }
      } else if (
        link.link !== "#" &&
        currentRoute.startsWith(link.link) &&
        link.link !== PAGE_ROUTES.dashboard.base
      ) {
        matchingAllowLists.push(link.allow);
      }
    }

    if (matchingAllowLists.length === 0) return;

    const isAllowed = matchingAllowLists.some(
      (allow) => allow.length === 0 || allow.includes(role),
    );
    if (!isAllowed) {
      toast.error(MESSAGES.MSG_YOU_DON_T_HAVE_ACCESS_TO_THAT_PAGE);
      router.replace(PAGE_ROUTES.dashboard.base);
    }
  }, [user, currentRoute, router, effectiveNavLinks, networkEnabled, isTeamLead, teamStandingFetched, navRole, desk]);

  // Show loader while checking authentication or fetching user
  if (isCheckingAuth || (isFetching && !user)) {
    return <Loader message="Loading dashboard..." />;
  }

  // Don't render dashboard if no user (safety check)
  if (!user) {
    return null;
  }

  const handleLogOut = async () => {
    try {
      await axiosRequest.post("/auth/logout");
    } catch {
      // Proceed with client-side logout even if API call fails
    }

    // Clear cookie first so any in-flight check sees no token
    Cookies.remove("token", { path: "/" });
    syncReceptionistMode(null);

    // Synchronously clear redux-persist storage. persistor.purge() is async
    // and races the navigation; clearing localStorage directly is reliable.
    try {
      localStorage.removeItem("persist:auth");
    } catch {
      /* ignore (SSR / privacy mode) */
    }

    // Hard navigation with replace() — does NOT add a history entry, which
    // prevents the back-forward refresh loop. We deliberately skip dispatch
    // (clearUser) and queryClient.removeQueries here: those trigger a
    // Dashboard re-render whose auth-check effect fires a competing
    // router.replace() before window.location takes over. After
    // window.location.replace the JS context tears down anyway.
    window.location.replace("/auth/login");
  };

  // Re-open the cookie-consent banner. Clearing + reloading re-evaluates the
  // analytics gate from scratch, so already-loaded scripts stop and the banner
  // shows again for a fresh choice.
  const openCookieSettings = () => {
    clearConsent();
    window.location.reload();
  };

  return (
    <MobileMenuContext.Provider value={mobileMenuCtx}>
      <div className="h-screen supports-[height:100dvh]:h-dvh size-full relative">
        {/* Mobile Menu Toggle — hidden on small screens where bottom nav is shown */}
        <button
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          className="hidden md:flex lg:hidden fixed top-4 left-4 z-50 p-3 rounded-lg bg-primary text-white hover:bg-primary/90
                   shadow-lg active:scale-95 transition-transform min-w-[48px] min-h-[48px] items-center justify-center"
          aria-label={isMobileMenuOpen ? "Close menu" : "Open menu"}
        >
          {isMobileMenuOpen ? <IoClose size={28} /> : <IoMenu size={28} />}
        </button>

        {/* Sidemenu */}
        <div
          className={`
                fixed lg:absolute w-[85%] sm:w-[75%] lg:w-[26%] xl:w-[20%] 2xl:w-[18%] 
                bg-primary text-background h-full 
                transition-transform duration-300 ease-in-out z-40
                ${
                  isMobileMenuOpen
                    ? "translate-x-0"
                    : "-translate-x-full lg:translate-x-0"
                }
            `}
        >
          <div className="size-full">
            <div className="w-full flex justify-center items-center ">
              <div className="relative mt-8 mb-14">
                <Image
                  src="/svg/logo_text_white.svg"
                  alt="logo"
                  height={170}
                  width={170}
                />
                {user?.role === "ADMIN" ? (
                  <Image
                    src="/svg/admin_text.svg"
                    alt="admin"
                    className="absolute -bottom-1 right-0.5"
                    height={30}
                    width={30}
                  />
                ) : user?.role === "AGENT" ? (
                  <h3 className="absolute right-0.5 font-tt-firs-neue-trl">
                    AGENT
                  </h3>
                ) : null}
              </div>
            </div>
            <div
              className={`
                            w-full h-[82%] overflow-y-auto
                            [&::-webkit-scrollbar]:w-[6px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-teal-800
                        `}
            >
              {effectiveNavLinks.map((el, index) =>
                el.allow.includes(navRole) ? (
                  <SideNav
                    key={index}
                    index={index}
                    link={el}
                    role={navRole}
                    route={currentRoute}
                    onNavigate={() => setIsMobileMenuOpen(false)}
                  />
                ) : null,
              )}
            </div>
            {/* Footer: Cookie settings (production only) + Logout — extra bottom
              padding on mobile to clear the bottom nav */}
            <div className="absolute bottom-0 w-full flex flex-col items-center border-t-2 border-teal-700/70 bg-primary pb-16 md:pb-0">
              {ANALYTICS_CONFIGURED && (
                <button
                  onClick={openCookieSettings}
                  className="text-left flex gap-4 pl-7 py-3 hover:bg-teal-600/60 w-full text-white/70 hover:text-white items-center"
                >
                  <Icon icon="mdi:cookie-outline" width="18" height="18" />
                  <span className="text-sm">Cookie settings</span>
                </button>
              )}
              <button
                onClick={handleLogOut}
                className="text-left flex gap-4 pl-7 py-4 hover:bg-teal-600/60 w-full text-white min-h-[56px] items-center"
              >
                <Icon
                  icon="ic:baseline-logout"
                  width="20"
                  height="20"
                  style={{ color: "white" }}
                />
                <span className="text-base">Logout</span>
              </button>
            </div>
          </div>
        </div>

        {/* Main Content.
            Sized to the VISIBLE viewport (dvh), not 100vh. On iOS, 100vh is the
            height with Safari's toolbars retracted — but they only retract when
            the document scrolls, and this column scrolls internally, so the
            bottom of the column can sit under Safari's bottom toolbar.

            Written as a `supports-[...]` variant, not as `h-screen h-dvh`:
            Tailwind emits `.h-dvh` BEFORE `.h-screen`, so listing both plainly
            lets the fallback win and silently undoes the fix. A variant rule
            always lands after the base utilities. */}
        <div
          className={`
                lg:ml-[26%] xl:ml-[20%] 2xl:ml-[18%] w-full lg:w-[74%] xl:w-[80%] 2xl:w-[82%]
                transition-all duration-300 ease-in-out flex flex-col h-screen supports-[height:100dvh]:h-dvh overflow-hidden
            `}
        >
          <div className="w-full h-14 md:h-20 flex-shrink-0 flex justify-between items-center px-4 sm:px-6 lg:px-10 bg-white border-b border-b-zinc-200/80">
            {/* Spacer for tablet menu button (hidden on mobile where bottom nav is used) */}
            <div className="hidden md:block lg:hidden w-12"></div>

            <div className="w-1/2 hidden md:block">
              <AutoBreadcrumb />
            </div>
            <div className="w-full md:w-1/2 xl:w-2/3 flex justify-end gap-2 sm:gap-3 items-center">
              {/* Receptionist mode: whose front desk this is, always in view. */}
              {desk && (
                <div
                  className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-teal-50 border border-teal-200 text-primary text-xs sm:text-sm font-medium max-w-[60vw] truncate"
                  title="You are working as a receptionist. You see only what the owner gave you."
                >
                  <Icon icon="solar:user-id-linear" width={18} />
                  <span className="truncate">
                    Front desk for {desk.owner?.name || "your owner"}
                  </span>
                </div>
              )}
              {/* Gateway Balances — admin only.
                data-clarity-mask: keep merchant balances out of Clarity session
                recordings (defense in depth on top of project-level mask mode). */}
              {isAdmin && (
                <div
                  data-clarity-mask="true"
                  className="hidden lg:flex items-center gap-3 mr-2 px-3 py-1.5 bg-gray-50 rounded-lg border border-gray-100"
                >
                  {gatewayLoading ? (
                    <div className="flex items-center gap-3">
                      <div className="w-24 h-4 bg-gray-200 rounded animate-pulse" />
                      <div className="w-px h-4 bg-gray-200" />
                      <div className="w-24 h-4 bg-gray-200 rounded animate-pulse" />
                    </div>
                  ) : (
                    (() => {
                      const balances = gatewayData?.data?.data ?? {};
                      const fmt = (n: number) =>
                        new Intl.NumberFormat("en-NG", {
                          style: "currency",
                          currency: "NGN",
                          maximumFractionDigits: 0,
                        }).format(n);
                      return (
                        <>
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${balances.paystack?.isAvailable ? "bg-green-500" : "bg-red-400"}`}
                            />
                            <span className="text-[10px] font-medium text-gray-500">
                              PS
                            </span>
                            <span className="text-xs font-bold text-gray-800">
                              {balances.paystack?.isAvailable
                                ? fmt(balances.paystack.available)
                                : "N/A"}
                            </span>
                          </div>
                          <div className="w-px h-4 bg-gray-200" />
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${balances.monnify?.isAvailable ? "bg-green-500" : "bg-red-400"}`}
                            />
                            <span className="text-[10px] font-medium text-gray-500">
                              MN
                            </span>
                            <span className="text-xs font-bold text-gray-800">
                              {balances.monnify?.isAvailable
                                ? fmt(balances.monnify.available)
                                : "N/A"}
                            </span>
                          </div>
                        </>
                      );
                    })()
                  )}
                </div>
              )}

              {networkEnabled &&
                agentTier &&
                (() => {
                  const cfg = TIER_CONFIG[agentTier];
                  return (
                    <span
                      className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border ${cfg.bg} ${cfg.color} ${cfg.border}`}
                    >
                      <Icon icon={cfg.icon} width="14" />
                      {cfg.label}
                    </span>
                  );
                })()}
              <div
                className="flex items-center cursor-pointer hover:bg-gray-50 rounded-lg p-2 transition-colors"
                onClick={handleClick}
              >
                {user?.profile?.profileImage ? (
                  <Image
                    src={user?.profile?.profileImage}
                    alt="profile"
                    width={40}
                    height={40}
                    className="rounded-full"
                  />
                ) : (
                  <div className="w-10 h-10 flex items-center justify-center bg-[#124452] text-white text-lg font-bold rounded-full">
                    {firstLetter}
                  </div>
                )}

                <div className="ml-2 text-[12px] hidden sm:block">
                  <p className="">
                    {user?.profile?.firstName || "Welcome Back"}
                  </p>
                  <p className="-mt-1 text-zinc-400 truncate max-w-[120px]">
                    {user?.email}
                  </p>
                </div>
              </div>
            </div>
          </div>
          <div className="px-2 sm:px-1 md:px-1 py-2 sm:py-1 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-2 w-full flex-1 overflow-y-auto">
            {children}
          </div>
        </div>

        {/* Bottom Navigation — mobile only */}
        <BottomNav />

        {/* Mobile Menu Overlay */}
        {isMobileMenuOpen && (
          <div
            className="fixed inset-0 bg-black/50 z-30 lg:hidden"
            onClick={() => setIsMobileMenuOpen(false)}
          />
        )}
      </div>
    </MobileMenuContext.Provider>
  );
}
