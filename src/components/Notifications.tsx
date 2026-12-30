"use client";

import { useEffect, useState, useCallback } from "react";
import { dayKey, deadline, taskHref } from "@/lib/schedule";
import { scheduleChanged } from "@/lib/useScheduleRefresh";
import Link from "next/link";
import { Bell, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

interface Notification {
  id: string;
  type: "event" | "task";
  title: string;
  message: string;
  time: string;
  url: string;
  taskId?: string;
}

export function NotificationBell() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [open, setOpen] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState(false);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications");
      if (res.ok) setNotifications(await res.json());
    } catch {}
  }, []);

  useEffect(() => {
    if ("Notification" in window) {
      setPermissionGranted(Notification.permission === "granted");
    }
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  useEffect(() => {
    if (open) fetchNotifications();
  }, [open, fetchNotifications]);

  const markTaskDone = async (notification: Notification) => {
    if (!notification.taskId) return;
    try {
      const res = await fetch("/api/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: notification.taskId, status: "done" }),
      });
      if (!res.ok) throw new Error();
      scheduleChanged();
      toast.success("Task completed!");
      setNotifications((prev) => prev.filter((n) => n.id !== notification.id));
    } catch {
      toast.error("Failed to update task");
    }
  };

  const enablePush = async () => {
    if (!("Notification" in window)) return;
    const permission = await Notification.requestPermission();
    setPermissionGranted(permission === "granted");
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Notifications" className="relative">
          <Bell className="w-5 h-5" />
          {notifications.length > 0 && (
            <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-red-500 text-white text-[10px] rounded-full flex items-center justify-center">
              {notifications.length}
            </span>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between">
            Notifications
            {!permissionGranted && (
              <Button variant="outline" size="sm" onClick={enablePush}>
                Enable push
              </Button>
            )}
          </DialogTitle>
          <DialogDescription>
            {notifications.length > 0
              ? `${notifications.length} item${notifications.length > 1 ? "s" : ""} need attention`
              : "You're all caught up"}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 max-h-80 overflow-y-auto">
          {notifications.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">
              All caught up!
            </p>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className="flex items-start gap-3 p-3 rounded-lg border border-border hover:bg-accent transition-colors"
              >
                <Badge variant={n.type === "event" ? "default" : "secondary"}>
                  {n.type === "event" ? "Event" : "Task"}
                </Badge>
                <Link onClick={()=>setOpen(false)} className="flex-1 min-w-0 hover:underline"
                  href={n.taskId ? taskHref(n.taskId,n.time) : "/calendar?view=day&date="+dayKey(new Date(n.time))+"&event="+encodeURIComponent(n.id.slice(6))}>
                  <p className="text-sm font-medium truncate">{n.title}</p>
                  <p className="text-xs text-muted-foreground">{n.taskId ? "Due "+deadline(n.time).toLocaleDateString() : new Date(n.time).toLocaleString(undefined,{weekday:"short",hour:"numeric",minute:"2-digit"})}</p>
                </Link>
                {n.type === "task" && n.taskId && (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => markTaskDone(n)}
                      className="p-1.5 rounded-md hover:bg-green-100 dark:hover:bg-green-900/30 text-muted-foreground hover:text-green-600 transition-colors"
                      title="Mark done"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>

                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
