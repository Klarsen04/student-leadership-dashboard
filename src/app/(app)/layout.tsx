"use client";

import Script from "next/script";

import { SessionProvider } from "@/components/SessionProvider";
import { Toaster } from "sonner";
import { useSettingsAccount } from "@/lib/synced-setting";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { NotionSync } from "@/components/year/NotionSync";
import { Sidebar } from "@/components/Sidebar";
import { BottomNav } from "@/components/BottomNav";
import { AnimatedBackground } from "@/components/AnimatedBackground";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <Script src="/register-sw.js" strategy="afterInteractive" />
      <SignedInShell>{children}</SignedInShell>
      <Toaster richColors position="top-center" />
    </SessionProvider>
  );
}

function SignedInShell({ children }: { children: React.ReactNode }) {
  const { status, data } = useSession();
  const ready=useSettingsAccount(data?.user?.id);
  const router = useRouter();

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
  }, [status, router]);

  if (status === "loading" || (status === "authenticated" && !ready)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-500 to-blue-500 animate-pulse" />
          <span className="text-sm text-muted-foreground">Loading...</span>
        </div>
      </div>
    );
  }

  if (status === "unauthenticated") return null;

  return (
    <div key={data?.user?.id} className="min-h-screen flex relative">
      {data?.notionConnected && <NotionSync />}
      <AnimatedBackground />
      <Sidebar />
      <main className="relative z-10 flex-1 min-w-0 p-4 md:p-8 overflow-auto pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-8">
        {children}
      </main>
      <BottomNav />
    </div>
  );
}
