import {
  ChartPie,
  Download,
  House,
  type Icon,
  Info,
  LayoutGrid,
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
  { href: "/records", label: "Activity", icon: Receipt },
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
        description: "A monthly limit for each category",
        icon: Target,
      },
      {
        href: "/recurring",
        label: "Recurring",
        description: "Rent, salary and subscriptions that repeat",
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
        description: "Where your money sits, and what it adds up to",
        icon: Wallet,
      },
      {
        href: "/investments",
        label: "Investments",
        description: "SIPs, FDs and more: what went in and came out",
        icon: TrendingUp,
      },
      {
        href: "/lent-borrowed",
        label: "Lent and borrowed",
        description: "Money between you and people, and settling it",
        icon: Users,
      },
      {
        href: "/groups",
        label: "Groups",
        description: "Split bills with friends and settle up",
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
        description: "Rename, reorder and merge your categories",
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
        description: "Bring in records from a bank or another app's CSV",
        icon: Upload,
      },
      {
        href: "/export",
        label: "Export",
        description: "Download your records, back up and restore",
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
        description: "Name, currency, week start, theme and password",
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
  const paths = includeOwned ? [item.href, ...(item.owns ?? [])] : [item.href];
  return paths.some((path) => isPathActive(path, pathname));
}
