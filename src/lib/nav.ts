import {
  ChartPie,
  Download,
  House,
  type Icon,
  Info,
  LayoutGrid,
  MessageSquare,
  PiggyBank,
  Receipt,
  Repeat,
  Settings,
  Shapes,
  Store,
  Target,
  TrendingUp,
  Upload,
  Users,
  UsersGroup,
  Wallet,
} from "@/components/icons";

export type NavItem = {
  href: string;
  label: string;
  icon: Icon;
  /** Also treat these path prefixes as "this tab is active". */
  owns?: string[];
};

/** The five bottom tabs (mobile) / sidebar links (>= lg). */
export const NAV_ITEMS: NavItem[] = [
  { href: "/home", label: "Home", icon: House },
  { href: "/records", label: "Activity", icon: Receipt, owns: ["/review"] },
  { href: "/analysis", label: "Insights", icon: ChartPie },
  {
    href: "/more",
    label: "More",
    icon: LayoutGrid,
    owns: [
      "/about",
      "/accounts",
      "/budgets",
      "/categories",
      "/export",
      "/import",
      "/investments",
      "/lent-borrowed",
      "/groups",
      "/payees",
      "/recurring",
      // Under /review in the address, but opened from More.
      "/review/setup",
      "/settings",
    ],
  },
];

/** Secondary destinations, listed on the More tab. */
export const MORE_GROUPS = [
  {
    title: "Plan",
    items: [
      {
        href: "/budgets",
        label: "Budgets",
        description: "A limit for each category",
        icon: Target,
      },
      {
        href: "/recurring",
        label: "Recurring",
        description: "Rent, salary, subscriptions",
        icon: Repeat,
      },
      {
        href: "/investments/goals",
        label: "Goals",
        description: "What you are saving towards",
        icon: PiggyBank,
      },
    ],
  },
  {
    title: "Money",
    items: [
      {
        href: "/accounts",
        label: "Accounts",
        description: "Where your money sits",
        icon: Wallet,
      },
      {
        href: "/investments",
        label: "Investments",
        description: "SIPs, FDs and what they earned",
        icon: TrendingUp,
      },
      {
        href: "/lent-borrowed",
        label: "Lent and borrowed",
        description: "Money between you and people",
        icon: Users,
      },
      {
        href: "/groups",
        label: "Groups",
        description: "Split bills and settle up",
        icon: UsersGroup,
      },
    ],
  },
  {
    title: "Organise",
    items: [
      {
        href: "/categories",
        label: "Categories",
        description: "Rename, reorder and merge",
        icon: Shapes,
      },
      {
        href: "/payees",
        label: "Payees",
        description: "Who you pay most",
        icon: Store,
      },
    ],
  },
  {
    title: "Your data",
    items: [
      {
        href: "/import",
        label: "Import",
        description: "From a bank or app CSV",
        icon: Upload,
      },
      {
        href: "/review/setup",
        label: "Bank SMS",
        description: "Share or paste them for your OK",
        icon: MessageSquare,
      },
      {
        href: "/export",
        label: "Export",
        description: "Download, back up and restore",
        icon: Download,
      },
    ],
  },
  {
    title: "App",
    items: [
      {
        href: "/settings",
        label: "Settings",
        description: "Name, currency and theme",
        icon: Settings,
      },
      {
        href: "/about",
        label: "About",
        description: "What this is, and what it keeps",
        icon: Info,
      },
    ],
  },
] as const;

/** The same screens as one list, for the command palette. */
export const MORE_ITEMS = MORE_GROUPS.flatMap((group) => [...group.items]);

/** True for the route itself and anything nested under it. */
export function isPathActive(href: string, pathname: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Whether a tab should be highlighted.
 *
 * `includeOwned` is what keeps the two navs honest: the bottom bar has no
 * Categories/Settings tab, so More stands in for them, while the sidebar lists
 * them separately and would otherwise highlight two entries at once.
 */
export function isNavItemActive(
  item: NavItem,
  pathname: string,
  { includeOwned = true }: { includeOwned?: boolean } = {},
): boolean {
  if (!includeOwned) return isPathActive(item.href, pathname);
  const best = (of: NavItem) =>
    [of.href, ...(of.owns ?? [])]
      .filter((path) => isPathActive(path, pathname))
      .reduce((longest, path) => Math.max(longest, path.length), 0);
  const mine = best(item);
  // The closest match wins, so /review/setup is More's and not Activity's.
  return mine > 0 && NAV_ITEMS.every((other) => best(other) <= mine);
}
