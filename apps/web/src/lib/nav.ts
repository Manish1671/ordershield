import {
  Gauge,
  LayoutDashboard,
  type LucideIcon,
  MessageSquareText,
  Package,
  Settings,
  Store,
  Workflow,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  /** For the top bar, where the full label is too long. */
  short?: string;
  icon: LucideIcon;
  /** Extra words the command palette finds it by. */
  words?: string;
}

/** The dashboard's pages, in the order the menu lists them. */
export const NAV: { heading: string; items: NavItem[] }[] = [
  {
    heading: "Daily work",
    items: [
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard, words: "home analytics map" },
      { href: "/orders", label: "Orders", icon: Package },
      { href: "/messages", label: "Messages", icon: MessageSquareText, words: "whatsapp sms chat" },
    ],
  },
  {
    heading: "How orders are decided",
    items: [
      { href: "/rules", label: "Rules", icon: Workflow, words: "automation" },
      { href: "/model", label: "Risk model", icon: Gauge, words: "machine learning ml" },
    ],
  },
  {
    heading: "Setup",
    items: [
      {
        href: "/integrations",
        label: "Stores & API keys",
        short: "Stores",
        icon: Store,
        words: "webhook connect",
      },
      { href: "/settings", label: "Settings", icon: Settings, words: "cost channel" },
    ],
  },
];
