import {
  LayoutDashboard,
  Calendar,
  CheckSquare,
  CalendarRange,
  NotebookPen,
  BookOpen,
  BarChart3,
  Settings,
  CookingPot,
} from "lucide-react";

export const primaryNav = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/calendar", label: "Calendar", icon: Calendar },
  { href: "/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/year", label: "2027 Planner", icon: CalendarRange },
];
export const moreNav = [
  { href: "/meals", label: "Meal planner", icon: CookingPot },
  { href: "/planner", label: "Notebooks", icon: NotebookPen },
  { href: "/reflections", label: "Reflections", icon: BookOpen },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];
