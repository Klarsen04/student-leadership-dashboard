"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import { useMicro, SOFT_SPRING, SPRING } from "@/components/micro-motion";
import { Sparkles, LogOut } from "lucide-react";
import { NotificationBell } from "@/components/Notifications";
import { primaryNav, moreNav } from "./navigation";

const nav=[...primaryNav,...moreNav];

export function Sidebar() {
  const pathname = usePathname();
  const { data: session } = useSession();

  const micro = useMicro();

  return (
    <>
      <aside className="hidden md:flex sticky top-0 h-screen w-[228px] lg:w-[248px] shrink-0 flex-col z-50 bg-background border-r border-border">
        {/* Logo */}
        <div className="p-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-500 to-blue-500 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-base tracking-tight">Leadora</span>
          </div>
          <div className="flex items-center gap-1">
            <NotificationBell />

          </div>
        </div>

        {/* Navigation */}
        <nav aria-label="Main" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {nav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <motion.div
                key={item.href}
                whileHover={micro.reduce ? undefined : { x: 3 }}
                whileTap={micro.reduce ? undefined : { scale: 0.98 }}
                transition={SPRING}
                className="relative"
              >
                {active && !micro.reduce && (
                  <motion.span
                    layoutId="sidebar-active-indicator"
                    transition={SOFT_SPRING}
                    className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-full bg-purple-400"
                  />
                )}
                <Link
                  href={item.href}
                  aria-current={active?"page":undefined}
                  className={cn(
                    "nav-item group",
                    active ? "nav-item-active" : "nav-item-inactive"
                  )}
                >
                  <motion.span
                    className="inline-flex"
                    whileHover={micro.reduce ? undefined : { scale: 1.15, rotate: -6 }}
                    transition={SPRING}
                  >
                    <Icon className={cn("w-[18px] h-[18px]", active && "text-purple-400")} />
                  </motion.span>
                  {item.label}
                </Link>
              </motion.div>
            );
          })}
        </nav>

        {/* User Section */}
        <div className="p-3 border-t border-border">
          <div className="flex items-center gap-3 px-3 py-2.5 mb-1">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500/30 to-blue-500/30 border border-purple-500/30 flex items-center justify-center text-purple-300 text-xs font-semibold">
              {session?.user?.name?.[0] || "?"}
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-sm font-medium truncate block">
                {session?.user?.name || "User"}
              </span>
              <span className="text-[11px] text-muted-foreground truncate block">
                {session?.user?.email || ""}
              </span>
            </div>
          </div>
          <motion.button
            onClick={() => signOut({ callbackUrl: "/" })}
            className="nav-item nav-item-inactive w-full"
            whileHover={micro.reduce ? undefined : { x: 3 }}
            whileTap={micro.reduce ? undefined : { scale: 0.98 }}
            transition={SPRING}
          >
            <motion.span
              className="inline-flex"
              whileHover={micro.reduce ? undefined : { scale: 1.15, rotate: -6 }}
              transition={SPRING}
            >
              <LogOut className="w-[18px] h-[18px]" />
            </motion.span>
            Sign out
          </motion.button>
        </div>
      </aside>
    </>
  );
}
