"use client";
import { allTasks as loadAllTasks } from "@/lib/year/allTasks";

import Link from "next/link";
import { useCalendarCards, CalendarCards, type CalendarCard } from "@/components/tasks/CalendarCards";
import { dayKey, isOverdue, taskDay, taskTime, taskInstant, validDay, taskHref, taskCalendarHref, showTaskCard } from "@/lib/schedule";
import { useScheduleRefresh, scheduleChanged } from "@/lib/useScheduleRefresh";
import { useSyncedSetting } from "@/lib/synced-setting";
import { useEffect, useState, useRef, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { format, startOfWeek, addDays, addWeeks, isSameWeek } from "date-fns";
import { Plus, Check, Trash2, Play, Pause, RotateCcw, ChevronLeft, ChevronRight, ArrowLeft, CalendarDays } from "lucide-react";
import { toast } from "sonner";
import Image from "next/image";
import { motion } from "motion/react";
import { useMicro, SPRING, SOFT_SPRING } from "@/components/micro-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PriorityDot } from "@/components/PriorityDot";
import { TASK_PRIORITIES } from "@/lib/utils";
import { TAPES, DayTabs, CassetteDisplay, getGradientBg } from "@/components/tasks/TapeShelf";
import { useShelfIntro } from "@/components/tasks/intro-tasks-shelf";

interface Task {
  id: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  priority: string;
  status: string;
  role: string;
  hours: number | null;
  recurrence: string | null;
  parentTaskId?: string | null;
  createdAt: string;
}

type ViewState = "shelf" | "tape-open" | "board";

async function generateRepeats() {
  const response = await fetch("/api/tasks/generate", {
    method: "POST",
    headers: { "X-Time-Zone": Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" },
  });
  if (!response.ok) throw new Error("Could not create repeating tasks");
}

export default function TasksPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [selectedDay, setSelectedDay] = useState<number | null>(() => {
    const dayParam = searchParams.get("day");
    if (dayParam !== null) {
      const parsed = parseInt(dayParam);
      if (parsed >= 0 && parsed <= 6) return parsed;
    }
    return null;
  });
  const [view, setView] = useState<ViewState>(() => {
    if (searchParams.get("day") !== null) return "board";
    return "shelf";
  });
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);
  const [editTarget, setEditTarget] = useState<Task | null>(null);
  // Calendar and search can open this dialog without a mounted trigger.
  const returnTask = useRef<string | null>(null);
  function closeEditor() {
    returnTask.current = editTarget?.id ?? null;
    setEditTarget(null);
  }
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [showFullAdd, setShowFullAdd] = useState(false);
  const [fullAddTitle, setFullAddTitle] = useState("");
  const [focusTime, setFocusTime] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);
  const [focusElapsed, setFocusElapsed] = useState(0);
  const [focusTask, setFocusTask] = useState<Task | null>(null);
  const [query,setQuery]=useState("");
  const reads=useRef(0);
  const focusStart = useRef(0);
  const [logging, setLogging] = useState(false);
  const dateParam = searchParams.get("date");
  const micro = useMicro();
  const shelfRef = useRef<HTMLDivElement | null>(null);

  // One-time signature entrance for the shelf view (once per session, gated on
  // the shelf being visible + data loaded). Presentation only.
  useShelfIntro(shelfRef, view === "shelf" && !loading);

  // A Saturday board stays on the selected day when the schedule clock crosses Sunday.
  const pinned = validDay(dateParam) ? new Date(dateParam + "T12:00") : null;
  const weekStart = startOfWeek(pinned ?? new Date(), { weekStartsOn: 0 });
  const activeDayIndex = pinned?.getDay() ?? selectedDay ?? new Date().getDay();
  const selectedDate = addDays(weekStart, activeDayIndex);
  const isCurrentWeek = isSameWeek(new Date(), weekStart, { weekStartsOn: 0 });
  const noteKey = `leadership-os-note-${format(selectedDate, "yyyy-MM-dd")}`;
  const tape = TAPES[activeDayIndex];
  const {value:dailyNote,setValue:saveDailyNote}=useSyncedSetting({key:noteKey,fallback:""});
  const editId=searchParams.get("edit");
  const newTask=searchParams.has("new");
  const showBoard=(d:Date)=>window.history.replaceState(null,"","/tasks?date="+dayKey(d));
  useEffect(()=>{
    if(validDay(dateParam) || editId || newTask) {
      const d=validDay(dateParam)? new Date(dateParam+"T12:00"):new Date();
      setSelectedDay(d.getDay());
      setView("board");
    } else if(!searchParams.has("day")) {
      setView("shelf");
    }
  },[dateParam,editId,newTask,searchParams]);

  useEffect(()=>{
    if (loading || loadFailed || (!editId && !newTask)) return;
    const task=tasks.find(t=>t.id===editId);
    if(newTask) setShowFullAdd(true);
    else if(task) setEditTarget(task);
    else toast.info("This task is no longer available.");
    const d=task?.dueDate ? taskDay(task.dueDate) : validDay(dateParam)?dateParam:dayKey(new Date());
    showBoard(new Date(d+"T12:00"));
  },[loading,loadFailed,editId,newTask,tasks,dateParam]);

  const fetchTasks = useCallback(async () => {
    const seq = ++reads.current;
    try {
      const result = await loadAllTasks();
      if (seq !== reads.current) return;
      setTasks(result);
      setLoadFailed(false);
    } catch {
      if (seq !== reads.current) return;
      setLoadFailed(true);
      toast.error("Failed to load tasks");
    } finally {
      // An older request must not release the editor before its task is available.
      if (seq === reads.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    generateRepeats()
      .catch(() => { if (active) toast.error("Could not refresh repeating tasks."); })
      .finally(() => { if (active) void fetchTasks(); });
    return () => { active = false; };
  }, [fetchTasks]);

  useScheduleRefresh(()=>{if(!editTarget && !showFullAdd && !deleteTarget) fetchTasks()});
  const changed=()=>{reads.current++; scheduleChanged()};

  useEffect(() => {
    if (!focusRunning) return;
    const timer = window.setInterval(() => {
      const elapsed = Math.min(focusTime, Math.max(0, Math.floor((Date.now() - focusStart.current) / 1000)));
      setFocusElapsed(elapsed);
      if (elapsed >= focusTime) {
        clearInterval(timer);
        setFocusRunning(false);
        toast.success("Focus session complete!");
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [focusRunning, focusTime]);

  const selectedDateStr = format(selectedDate, "yyyy-MM-dd");
  const today = format(new Date(), "yyyy-MM-dd");

  // A repeating deadline has its own card on the day it is due. Ordinary
  // checklist items still belong under their parent, even on older boards.
  const byId = new Map(tasks.map(t => [t.id, t]));
  const nested = (t: Task) => {
    if (!t.parentTaskId || t.id.startsWith("repeat-")) return false;
    const parent = byId.get(t.parentTaskId);
    if (!parent) return false;
    return !(parent.recurrence && t.dueDate && parent.title === t.title &&
      (!parent.dueDate || taskDay(parent.dueDate) !== taskDay(t.dueDate)));
  };
  const subtasksByParent = tasks.reduce<Record<string, Task[]>>((m, t) => {
    if (t.parentTaskId && nested(t)) (m[t.parentTaskId] ||= []).push(t);
    return m;
  }, {});

  const overdueCount = tasks.filter((t) => !nested(t) && isOverdue(t)).length;
  const dayTasks = tasks.filter((t) =>
    showTaskCard(t, t.parentTaskId && nested(t) ? byId.get(t.parentTaskId) : undefined, selectedDateStr, today)
  );

  const todoTasks = dayTasks.filter((t) => t.status === "todo");
  const inProgressTasks = dayTasks.filter((t) => t.status === "in_progress");
  const doneTasks = dayTasks.filter((t) => t.status === "done");
  const { cards, notice } = useCalendarCards(view === "board" ? selectedDateStr : "");
  const completed = doneTasks.length + cards.filter(c => c.status === "done").length;
  const totalDayTasks = dayTasks.length + cards.length;
  const completionPercent = totalDayTasks > 0 ? Math.round((completed / totalDayTasks) * 100) : 0;

  const updateTaskStatus = async (task: Task, newStatus: string) => {
    try {
      const res = await fetch("/api/tasks", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: task.id, status: newStatus }) });
      if (!res.ok) throw new Error();
      changed();
      setTasks((prev) => prev.map((t) => t.id === task.id ? { ...t, status: newStatus } : t));
    } catch { toast.error("Failed to update task"); }
  };

  const updateTaskPriority = async (task: Task, priority: string) => {
    try {
      const res = await fetch("/api/tasks", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: task.id, priority }) });
      if (!res.ok) throw new Error();
      changed();
      setTasks((prev) => prev.map((t) => t.id === task.id ? { ...t, priority } : t));
    } catch { toast.error("Failed to update priority"); }
  };

  const handleDrop = (taskId: string, newStatus: string) => {
    const task = tasks.find((t) => t.id === taskId);
    if (task && task.status !== newStatus) updateTaskStatus(task, newStatus);
  };

  function beginFocus(task: Task | null) {
    if (focusRunning || focusElapsed) return toast.info("Finish or reset your current session first.");
    if (task?.status === "todo") void updateTaskStatus(task, "in_progress");
    setFocusTask(task);
    focusStart.current = Date.now();
    setFocusRunning(true);
  }

  async function logFocus() {
    if (!focusTask || logging || focusElapsed < 60) return;
    const minutes = Math.round(focusElapsed / 60);
    setLogging(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: focusTask.id, focusMinutes: minutes }),
      });
      if (!res.ok) throw new Error();
      const saved = await res.json();
      setTasks(rows => rows.map(t => t.id === saved.id ? saved : t));
      changed();
      setFocusTask(null);
      setFocusElapsed(0);
      toast.success("Logged " + minutes + " min");
    } catch {
      toast.error("Could not log time. Check the connection and the task’s 24-hour limit.");
    } finally { setLogging(false); }
  }

  const quickAddTask = async (status: string) => {
    if (!newTaskTitle.trim()) return;
    const dueDate = format(selectedDate, "yyyy-MM-dd");
    try {
      const res = await fetch("/api/tasks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: newTaskTitle.trim(), status, dueDate, priority: "medium" }) });
      if (!res.ok) throw new Error();
      const task = await res.json();
      changed();
      setTasks((prev) => [...prev, { ...task, dueDate: task.dueDate || dueDate + "T00:00:00.000Z", createdAt: task.createdAt || new Date().toISOString(), status: task.status || status }]);
      setNewTaskTitle("");
      setAddingTo(null);
      toast.success("Task added");
    } catch { toast.error("Failed to add task"); }
  };

  const addSubtask = async (parent: Task, title: string) => {
    if (!title.trim()) return;
    const dueDate = parent.dueDate ? taskDay(parent.dueDate) : format(selectedDate, "yyyy-MM-dd");
    try {
      const res = await fetch("/api/tasks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: title.trim(), parentTaskId: parent.id, dueDate, priority: "medium" }) });
      if (!res.ok) throw new Error();
      const st = await res.json();
      changed();
      setTasks((prev) => [...prev, { ...st, createdAt: st.createdAt || new Date().toISOString() }]);
    } catch { toast.error("Failed to add subtask"); }
  };

  const deleteTask = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/tasks?id=${deleteTarget.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      changed();
      setTasks((prev) => prev.filter((t) => t.id !== deleteTarget.id && t.parentTaskId!==deleteTarget.id));
      toast.success("Task deleted");
    } catch { toast.error("Failed to delete task"); }
  };

  const formatTimer = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const openTape = (dayIndex: number) => {
    setSelectedDay(dayIndex);
    setView("tape-open");
  };

  const openBoard = () => {
    setView("board");
    showBoard(selectedDate);
  };

  const backToShelf = () => {
    setView("shelf");
    setSelectedDay(null);
    router.replace("/tasks", { scroll: false });
  };

  if (loadFailed && (!tasks.length || editId || newTask)) {
    return (
      <div role="alert" className="p-8 text-center space-y-3">
        <p>Couldn’t load your tasks. Check your connection and try again.</p>
        <Button onClick={() => void fetchTasks()}>Try again</Button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="h-full min-h-screen flex items-center justify-center relative z-20" style={{ background: "rgb(239, 239, 239)" }}>
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-blue-500 animate-pulse" />
          <span className="text-sm text-black/40">Loading your tapes...</span>
        </div>
      </div>
    );
  }

  // ========================
  // VIEW: TAPE SHELF (Landing)
  // ========================
  if (view === "shelf") {
    return (
      <div ref={shelfRef} className="min-h-screen -m-4 md:-m-8 flex flex-col overflow-hidden relative z-20" style={{ background: "rgb(239, 239, 239)" }}>
        {/* Header */}
        <header className="flex relative z-20 pt-8 md:pt-12 pb-2 px-5 md:px-16 justify-between items-start shrink-0">
          <div className="intro-logo flex flex-col items-start gap-1.5">
            <Image src="/tasktape/logo.svg" alt="Task Tape logo" width={100} height={58} className="h-[3.625rem] w-[6.25rem] object-contain" />
            <span className="block text-black/70 text-2xl text-center w-[6.25rem]" style={{ fontFamily: "var(--font-instrument-serif), Georgia, serif" }}>
              Task Tape
            </span>
          </div>
          <motion.button
            onClick={() => { showBoard(new Date()); }}
            whileHover={micro.reduce ? undefined : { scale: 1.05 }}
            whileTap={micro.reduce ? undefined : { scale: 0.95 }}
            transition={SPRING}
            className="mt-3 py-2 px-5 rounded-full border border-black/20 text-black/60 text-sm font-medium hover:border-black hover:text-black transition-colors"
          >
            Today’s tasks →
          </motion.button>
        </header>

        {/* Headline */}
        <div className="intro-headline relative z-10 mt-4 md:mt-1 mb-2 text-center">
          <h1
            className="text-[clamp(2.25rem,11vw,3rem)] xl:text-[4.875rem] leading-tight xl:leading-[4.625rem] text-black"
            style={{ fontFamily: "var(--font-instrument-serif), Georgia, serif" }}
          >
            PLAY. PLAN. DONE.
          </h1>
          <p className="mt-4 text-black/40 text-sm">
            Your week, organized one tape at a time.
          </p>
          <div className="mx-auto mt-5 max-w-xl px-4 flex flex-wrap gap-2 justify-center">
            <input aria-label="Open tasks for date" type="date" value={today} onChange={e=>{if(validDay(e.target.value))showBoard(new Date(e.target.value+"T12:00"))}} className="bg-white px-3 py-2 rounded-full border text-sm"/>
            <Link className="bg-black text-white rounded-full py-2 px-4 text-sm" href="/tasks?new=1">+ New task</Link>
            <input className="w-full rounded-2xl px-4 py-2 mt-1 bg-white border text-sm" type="search" aria-label="Find a task" placeholder="Search all dates, assignments and subtasks…" value={query} onChange={e=>setQuery(e.target.value)} />
            {query.trim() && <div className="bg-white rounded-2xl w-full text-left max-h-64 overflow-y-auto p-2">
              {tasks.filter(t=>t.title.toLowerCase().includes(query.trim().toLowerCase())).map(t=>
                <Link className="p-2 flex gap-3 justify-between hover:bg-violet-50 rounded-xl text-sm" href={taskHref(t.id,t.dueDate)} key={t.id}>
                  <span className="truncate">{t.status==="done"?"✓ ":isOverdue(t)?"Overdue · ":""}{t.title}</span>
                  <span className="shrink-0 text-black/60">{t.dueDate?taskDay(t.dueDate):"Unscheduled"}</span>
                </Link>)}
              {!tasks.some(t=>t.title.toLowerCase().includes(query.trim().toLowerCase())) && <p className="p-2 text-sm">No matching tasks.</p>}
            </div>}
          </div>
        </div>

        {/* Tape Shelf */}
        <div className="flex-1 flex flex-col items-center justify-center relative z-10">
          {/* Desktop shelf — each tape "opens" on hover: it lifts, its width
              grows and the day's cover art slides out from behind the spine,
              like pulling a cassette off the shelf. */}
          <div className="hidden xl:flex items-end justify-center gap-2.5 h-[540px]">
            {TAPES.map((t) => (
              <motion.button
                key={t.day}
                onClick={() => openTape(t.index)}
                initial="rest"
                whileHover={micro.reduce ? undefined : "open"}
                whileFocus={micro.reduce ? undefined : "open"}
                whileTap={micro.reduce ? undefined : { scale: 0.98 }}
                animate="rest"
                transition={SPRING}
                variants={{
                  rest: { y: 0, width: "5.75rem" },
                  // spine (5.75rem) + full-height cover (~22rem) so the opened
                  // tape matches the height of the surrounding spines.
                  open: { y: -18, width: "27.5rem" },
                }}
                className="intro-spine group relative shrink-0 cursor-pointer hover:z-30 h-[540px] overflow-visible"
                aria-label={`Open ${t.day} tasks`}
              >
                <div className="relative h-full w-full">
                  {/* cover art — hidden behind the spine at rest, slides out to
                      FULL height on hover (matches the spine height) */}
                  <motion.div
                    className="absolute bottom-0 right-0 h-full"
                    variants={{
                      rest: { width: 0, opacity: 0, x: 10 },
                      open: { width: "22rem", opacity: 1, x: 0 },
                    }}
                    transition={SPRING}
                  >
                    <div className="relative h-full w-[22rem]">
                      <Image
                        src={t.cover}
                        alt={`${t.day} cover`}
                        fill
                        className="object-contain object-bottom drop-shadow-xl"
                        sizes="352px"
                      />
                    </div>
                  </motion.div>
                  {/* spine — always visible on the left edge */}
                  <div className="absolute bottom-0 left-0 h-full w-[5.75rem]">
                    <Image
                      src={t.spine}
                      alt={`${t.day} spine`}
                      fill
                      className="object-contain object-bottom drop-shadow-md group-hover:drop-shadow-xl transition-all"
                      sizes="92px"
                    />
                  </div>
                </div>
              </motion.button>
            ))}
          </div>

          {/* Mobile shelf - horizontal scroll with first tape expanded */}
          <div className="xl:hidden flex items-end overflow-x-auto w-full px-5 py-6 gap-2">
            {TAPES.map((t, i) => (
              <motion.button
                key={t.day}
                aria-label={`Open ${t.day} tasks`}
                onClick={() => openTape(t.index)}
                whileTap={micro.reduce ? undefined : { scale: 0.96 }}
                transition={SPRING}
                className="intro-spine relative shrink-0 cursor-pointer"
                style={{ width: i === 1 ? "248px" : "51px", height: "300px" }}
              >
                {i === 1 ? (
                  <div className="relative w-full h-full flex">
                    <div className="relative w-[51px] h-full shrink-0">
                      <Image src={t.spine} alt={`${t.day} spine`} fill className="object-contain object-bottom" sizes="51px" />
                    </div>
                    <div className="relative w-[197px] h-full">
                      <Image src={t.cover} alt={`${t.day} cover`} fill className="object-contain object-bottom" sizes="197px" />
                    </div>
                  </div>
                ) : (
                  <div className="relative w-[51px] h-full">
                    <Image src={t.spine} alt={`${t.day} spine`} fill className="object-contain object-bottom drop-shadow-md" sizes="51px" />
                  </div>
                )}
              </motion.button>
            ))}
          </div>
        </div>

        {/* Footer */}
        <footer className="flex py-5 justify-center items-center shrink-0 text-black/40 text-xs">
          TASK TAPE | STUDENT LEADERSHIP OS
        </footer>
      </div>
    );
  }

  // ========================
  // VIEW: TAPE OPEN (Cassette Preview)
  // ========================
  if (view === "tape-open") {
    return (
      <div className="min-h-screen -m-4 md:-m-8 flex flex-col items-center justify-center overflow-hidden relative z-20" style={{ background: "rgb(239, 239, 239)" }}>
        {/* Back button */}
        <button
          onClick={backToShelf}
          className="absolute top-6 left-6 z-20 text-black/40 text-sm font-medium hover:text-black transition-colors"
        >
          ← Back to shelf
        </button>

        {/* Logo */}
        <div className="absolute top-6 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
          <Image src="/tasktape/logo.svg" alt="logo" width={54} height={32} className="h-8 w-[54px] object-contain" />
          <span className="text-black/70 text-xl" style={{ fontFamily: "var(--font-instrument-serif), Georgia, serif" }}>Task Tape</span>
        </div>

        {/* Color glow behind cassette */}
        <div
          className="absolute w-[480px] h-full top-0 left-1/2 -translate-x-1/2 pointer-events-none"
          style={{ backdropFilter: "blur(40px)" }}
        />
        <div
          className="absolute w-80 h-80 rounded-full blur-[80px] pointer-events-none opacity-40"
          style={{ background: `rgb(${tape.accentRgb})` }}
        />

        {/* Remaining spines visible in background */}
        <div className="absolute right-[15%] top-1/2 -translate-y-1/2 hidden lg:flex items-end gap-1 opacity-30 h-[400px]">
          {TAPES.filter((t) => t.index !== activeDayIndex).slice(0, 4).map((t) => (
            <div key={t.day} className="relative w-8 h-[300px]">
              <Image src={t.spine} alt="" fill className="object-contain object-bottom" sizes="32px" />
            </div>
          ))}
        </div>

        {/* Cassette */}
        <div className="relative z-10 flex flex-col items-center gap-8">
          <motion.div
            className="relative"
            initial={micro.reduce ? false : { opacity: 0, scale: 0.85, rotate: -6 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 220, damping: 18 }}
          >
            <div className="relative w-80 h-52 md:w-[560px] md:h-[373px] transform rotate-[-2deg]">
              <Image
                src={tape.cassette}
                alt={`${tape.day} cassette`}
                fill
                className="object-contain drop-shadow-2xl"
                sizes="(max-width: 768px) 320px, 560px"
                priority
              />
            </div>
          </motion.div>

          <div className="flex flex-col items-center gap-3">
            <p className="text-black/80 text-3xl" style={{ fontFamily: "var(--font-instrument-serif), Georgia, serif" }}>
              {tape.day}
            </p>
            <motion.button
              onClick={openBoard}
              whileHover={micro.reduce ? undefined : { scale: 1.05, y: -2 }}
              whileTap={micro.reduce ? undefined : { scale: 0.96 }}
              transition={SPRING}
              className="py-3 px-8 rounded-full bg-black text-white text-sm font-semibold shadow-lg hover:opacity-90 transition-opacity"
            >
              Open {tape.day}&apos;s Tasks →
            </motion.button>
            <button
              onClick={backToShelf}
              className="mt-1 text-black/40 text-xs hover:text-black/60 transition-colors"
            >
              ← Back to shelf
            </button>
          </div>
        </div>

        {/* Footer */}
        <footer className="absolute bottom-5 text-black/30 text-xs">
          TASK TAPE | STUDENT LEADERSHIP OS
        </footer>
      </div>
    );
  }

  // ========================
  // VIEW: TASK BOARD
  // ========================
  return (
    <div
      className="min-h-screen -m-4 md:-m-8 p-4 md:p-8 flex flex-col overflow-hidden transition-all duration-700 relative z-20"
      style={{ background: getGradientBg(tape.accentRgb), isolation: "isolate" }}
    >
      {/* Header */}
      <header className="flex flex-wrap gap-2 items-center justify-between shrink-0 mb-4">
        <button
          onClick={backToShelf}
          className="flex items-center gap-2 text-black/50 text-sm font-medium hover:text-black transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          All tasks
        </button>
        <div className="flex items-center gap-3">
          <Image src="/tasktape/logo.svg" alt="logo" width={54} height={32} className="h-8 w-[54px] object-contain" />
          <span className="text-black/70 text-xl" style={{ fontFamily: "var(--font-instrument-serif), Georgia, serif" }}>
            Task Tape
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button aria-label="Previous week" onClick={()=>showBoard(addWeeks(selectedDate,-1))} className="p-1.5 rounded-md hover:bg-black/5 text-black/50 hover:text-black transition-colors">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs text-black/50 font-medium min-w-[100px] text-center">
            {format(weekStart, "MMM d")} – {format(addDays(weekStart, 6), "MMM d")}
          </span>
          <button aria-label="Next week" onClick={()=>showBoard(addWeeks(selectedDate,1))} className="p-1.5 rounded-md hover:bg-black/5 text-black/50 hover:text-black transition-colors">
            <ChevronRight className="w-4 h-4" />
          </button>
          {!isCurrentWeek && (
            <button onClick={()=>showBoard(new Date())} className="text-xs px-2 py-0.5 rounded-full bg-black text-white hover:opacity-90 ml-1">Today</button>
          )}
        </div>
      </header>

      <div className="flex flex-wrap gap-4 items-center mb-5 text-sm font-medium">
        <input id="task-board-date" aria-label="Board date" type="date" className="rounded-full bg-white/80 py-2 px-3" value={selectedDateStr} onChange={e=>{if(validDay(e.target.value))showBoard(new Date(e.target.value+"T12:00"))}}/>
        <Link className="hover:underline" href={"/calendar?view=day&date="+selectedDateStr}>Calendar</Link>
        <Link className="hover:underline" href={"/year?section=Calendar&mode=Week&date="+selectedDateStr}>Planner</Link>
      </div>
      {/* Main two-panel layout */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-[minmax(300px,0.85fr)_minmax(400px,1.1fr)] gap-6 lg:gap-10">
        {/* Left: Cassette + Focus */}
        <section className="flex flex-col gap-4 order-2 lg:order-none">
          <div className="flex-1 min-h-[250px] lg:min-h-[350px] relative">
            <CassetteDisplay selectedDay={activeDayIndex} />
          </div>
          <div className="flex flex-col items-center gap-2 shrink-0">
            {focusRunning || focusElapsed > 0 ? (
              <div className="flex flex-col items-center gap-2 min-w-0">
                <div className="text-3xl font-mono font-bold text-black">{formatTimer(focusTime - focusElapsed)}</div>
                <div className="flex flex-wrap justify-center items-center gap-2">
                  {focusRunning ? (
                    <button onClick={() => setFocusRunning(false)} className="h-11 flex items-center gap-2 px-6 rounded-full bg-black text-white">
                      <Pause className="size-4" /> Pause
                    </button>
                  ) : (
                    <>
                      {focusElapsed < focusTime && <button disabled={logging} onClick={() => {
                        focusStart.current = Date.now() - focusElapsed * 1000;
                        setFocusRunning(true);
                      }} className="h-11 px-3 border rounded-full">Resume</button>}
                      {focusTask && focusElapsed >= 60 && <button disabled={logging} onClick={logFocus} className="h-11 px-4 bg-black text-white rounded-full">
                        {logging ? "Saving…" : "Log " + Math.round(focusElapsed / 60) + " min"}
                      </button>}
                    </>
                  )}
                  <button disabled={logging} aria-label="Reset focus timer" onClick={() => {
                    setFocusRunning(false); setFocusElapsed(0); setFocusTask(null);
                  }} className="h-11 w-11 flex items-center justify-center rounded-full border border-black/10">
                    <RotateCcw className="size-4" />
                  </button>
                </div>
                {focusTask && <p className="text-xs text-black/65 [overflow-wrap:anywhere]">Focusing on {focusTask.title}</p>}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2.5">
                <motion.button onClick={() => beginFocus(tasks.find(t => t.id === focusTask?.id) ?? null)} whileHover={micro.reduce ? undefined : { scale: 1.04, y: -2 }} whileTap={micro.reduce ? undefined : { scale: 0.96 }} transition={SPRING} className="h-13 flex items-center gap-2.5 py-3.5 px-7 rounded-full bg-black text-white font-medium shadow-lg hover:opacity-90 transition-opacity">
                  <Play className="w-4 h-4" /> Start Focus Session
                </motion.button>
                <p className="text-xs text-black/35">or press play on any task to begin</p>
                <div className="flex items-center gap-1.5">
                  {[15, 25, 45, 60].map((m) => (
                    <button key={m} onClick={() => { setFocusTime(m * 60); setFocusElapsed(0); }} className={`text-[10px] px-2 py-0.5 rounded-full transition-colors ${focusTime === m * 60 ? "bg-black/10 text-black font-semibold" : "text-black/40 hover:text-black/60"}`}>{m}m</button>
                  ))}
                </div>
                <select aria-label="Focus task" value={focusTask?.id || ""} onChange={(e) => setFocusTask(tasks.find((t) => t.id === e.target.value) || null)} className="text-xs text-black/50 bg-transparent border-0 focus:outline-none cursor-pointer text-center">
                  <option value="">No task selected</option>
                  {[...todoTasks, ...inProgressTasks].map((t) => (<option key={t.id} value={t.id}>{t.title}</option>))}
                </select>
              </div>
            )}
          </div>
        </section>

        {/* Right: Tabs + Kanban + Notes */}
        <section className="flex flex-col order-1 lg:order-none min-w-0">
          <DayTabs selectedDay={activeDayIndex} onSelectDay={d=>showBoard(addDays(weekStart,d))} />
          <div className="flex items-end justify-between mb-4">
            <div>
              <motion.h2 key={activeDayIndex} initial={micro.reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={SOFT_SPRING} className="text-4xl lg:text-5xl font-bold tracking-tight text-black" style={{ fontFamily: "var(--font-instrument-serif), Georgia, serif" }}>{tape.day}</motion.h2>
              <p className="mt-1 text-sm text-black/40">{totalDayTasks} {totalDayTasks === 1 ? "item" : "items"} · {completed} done</p>
            </div>
            <div className="text-right">
              <p className="text-4xl font-bold text-black">{completionPercent}%</p>
              <p className="text-xs text-black/40 uppercase tracking-wider">Complete</p>
            </div>
          </div>
          <div className="h-1.5 rounded-full bg-black/5 mb-5 overflow-hidden">
            <div className="h-full rounded-full transition-all duration-500" style={{ width: `${completionPercent}%`, backgroundColor: `rgb(${tape.accentRgb})` }} />
          </div>

          {notice && <div className="text-xs text-black/70 mb-3">{notice}</div>}
          {overdueCount > 0 && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-3 mb-4 text-sm text-red-800">
              <strong>{overdueCount} overdue</strong>
              {selectedDateStr === today ? (
                <span> · Included in To Do and In Progress</span>
              ) : (
                <button className="ml-2 underline" onClick={() => showBoard(new Date())}>
                  View all on today’s board
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 flex-1">
            <KanbanColumn cards={cards} day={selectedDateStr} title="To Do" count={todoTasks.length} accent={`rgb(${tape.accentRgb})`} dotColor="bg-black/60" tasks={todoTasks} onStatusChange={updateTaskStatus} onPriorityChange={updateTaskPriority} onDelete={setDeleteTarget} onEdit={setEditTarget} onDrop={handleDrop} onStartFocus={beginFocus} addingTo={addingTo} setAddingTo={setAddingTo} columnStatus="todo" newTaskTitle={newTaskTitle} setNewTaskTitle={setNewTaskTitle} onQuickAdd={quickAddTask} onOpenDetails={() => { setFullAddTitle(newTaskTitle); setShowFullAdd(true); }} subtasksByParent={subtasksByParent} onAddSubtask={addSubtask} nextStatus="in_progress" prevStatus={null} />
            <KanbanColumn cards={cards} day={selectedDateStr} title="In Progress" count={inProgressTasks.length} accent={`rgb(${tape.accentRgb})`} dotColor="bg-amber-500" tasks={inProgressTasks} onStatusChange={updateTaskStatus} onPriorityChange={updateTaskPriority} onDelete={setDeleteTarget} onEdit={setEditTarget} onDrop={handleDrop} onStartFocus={beginFocus} addingTo={addingTo} setAddingTo={setAddingTo} columnStatus="in_progress" newTaskTitle={newTaskTitle} setNewTaskTitle={setNewTaskTitle} onQuickAdd={quickAddTask} onOpenDetails={() => { setFullAddTitle(newTaskTitle); setShowFullAdd(true); }} subtasksByParent={subtasksByParent} onAddSubtask={addSubtask} nextStatus="done" prevStatus="todo" />
            <KanbanColumn cards={cards} day={selectedDateStr} title="Done" count={doneTasks.length} accent={`rgb(${tape.accentRgb})`} dotColor="bg-green-500" tasks={doneTasks} onStatusChange={updateTaskStatus} onPriorityChange={updateTaskPriority} onDelete={setDeleteTarget} onEdit={setEditTarget} onDrop={handleDrop} onStartFocus={() => {}} addingTo={addingTo} setAddingTo={setAddingTo} columnStatus="done" newTaskTitle={newTaskTitle} setNewTaskTitle={setNewTaskTitle} onQuickAdd={quickAddTask} onOpenDetails={() => { setFullAddTitle(newTaskTitle); setShowFullAdd(true); }} subtasksByParent={subtasksByParent} onAddSubtask={addSubtask} nextStatus={null} prevStatus="in_progress" />
          </div>

          <div className="mt-4 p-5 rounded-3xl bg-white border border-black/5 shadow-sm relative">
            <label className="text-[11px] font-semibold text-black/35 uppercase tracking-wider">Thoughts of the Day</label>
            <textarea value={dailyNote} onChange={(e) => saveDailyNote(e.target.value)} placeholder="What made today feel like today..." className="w-full mt-2 bg-transparent text-sm text-black/80 leading-relaxed resize-none focus:outline-none min-h-[80px] placeholder:text-black/25" />
          </div>
        </section>
      </main>

      <Dialog open={showFullAdd} onOpenChange={setShowFullAdd}>
        <DialogContent>
          <DialogHeader><DialogTitle>New Task</DialogTitle><DialogDescription>Add a detailed task for {tape.day}</DialogDescription></DialogHeader>
          <AddTaskForm defaultTitle={fullAddTitle} defaultDate={format(selectedDate, "yyyy-MM-dd")} onSaved={(day) => { setShowFullAdd(false); setFullAddTitle(""); if(day) showBoard(new Date(day+"T12:00")); changed(); }} />
        </DialogContent>
      </Dialog>

      <motion.button onClick={() => { setFullAddTitle(""); setShowFullAdd(true); }} whileHover={micro.reduce ? undefined : { scale: 1.06, y: -2 }} whileTap={micro.reduce ? undefined : { scale: 0.95 }} transition={SPRING} className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-6 right-6 h-12 px-5 rounded-full bg-black text-white shadow-lg hover:shadow-xl flex items-center justify-center gap-2 font-medium text-sm z-50">
        <Plus className="w-5 h-5" /> Add Task
      </motion.button>

      <Dialog open={!!editTarget} onOpenChange={(open) => !open && closeEditor()}>
        <DialogContent
          onCloseAutoFocus={(event) => {
            const id = returnTask.current;
            returnTask.current = null;
            if (!id) return;
            const target = document.getElementById("task-title-" + id) ?? document.getElementById("task-board-date");
            if (!target) return;
            event.preventDefault();
            target.focus({ preventScroll: true });
            target.scrollIntoView({ block: "center" });
          }}
        >
          <DialogHeader><DialogTitle>Edit Task</DialogTitle><DialogDescription>Update task details</DialogDescription></DialogHeader>
          {editTarget && <EditTaskForm task={editTarget} onSaved={(u) => { changed(); if(u.dueDate)showBoard(new Date(taskDay(u.dueDate)+"T12:00")); setTasks((p) => p.map((t) => t.id === u.id ? { ...t, ...u } : t)); closeEditor(); }} onCancel={closeEditor} />}
        </DialogContent>
      </Dialog>

      <ConfirmDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)} title="Delete task?" description={`"${deleteTarget?.title}" and any subtasks${deleteTarget?.recurrence ? " and repeats" : ""} will be permanently deleted.`} onConfirm={deleteTask} />
    </div>
  );
}

// ========================
// Sub-components
// ========================

function KanbanColumn({ cards, day, title, count, accent, dotColor, tasks, onStatusChange, onPriorityChange, onDelete, onEdit, onDrop, onStartFocus, addingTo, setAddingTo, columnStatus, newTaskTitle, setNewTaskTitle, onQuickAdd, onOpenDetails, subtasksByParent, onAddSubtask, nextStatus, prevStatus }: { cards: CalendarCard[]; day: string; title: string; count: number; accent: string; dotColor: string; tasks: Task[]; onStatusChange: (t: Task, s: string) => void; onPriorityChange: (t: Task, p: string) => void; onDelete: (t: Task) => void; onEdit: (t: Task) => void; onDrop: (id: string, s: string) => void; onStartFocus: (t: Task) => void; addingTo: string | null; setAddingTo: (s: string | null) => void; columnStatus: string; newTaskTitle: string; setNewTaskTitle: (s: string) => void; onQuickAdd: (s: string) => void; onOpenDetails: () => void; subtasksByParent: Record<string, Task[]>; onAddSubtask: (parent: Task, title: string) => void; nextStatus: string | null; prevStatus: string | null; }) {
  const scheduled = cards.filter(c => c.status === columnStatus);
  const [dragOver, setDragOver] = useState(false);
  const micro = useMicro();
  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between pb-2.5 px-1">
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${dotColor}`} />
          <span className="text-xs font-semibold text-black/55 uppercase tracking-wider">{title}</span>
        </div>
        <span className="min-w-[22px] py-0.5 px-2 rounded-full text-[11px] font-semibold text-black/40 text-center bg-black/5">{count + scheduled.length}</span>
      </div>
      <div className={`flex-1 p-2.5 rounded-2xl border bg-[rgb(232,231,229)] flex flex-col min-h-[200px] transition-all ${dragOver ? "ring-2 ring-black/10 bg-[rgb(225,224,222)] scale-[1.01]" : "border-black/5"}`} onDragOver={(e) => { e.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)} onDrop={(e) => { e.preventDefault(); setDragOver(false); const id = e.dataTransfer.getData("text/plain"); if (id) onDrop(id, columnStatus); }}>
        <div className="flex-1 overflow-auto pr-0.5 space-y-2">
          {tasks.length === 0 && !scheduled.length && !dragOver && addingTo !== columnStatus && (
            <p className="text-[11px] text-black/25 text-center py-6">{columnStatus === "todo" ? "No tasks yet" : columnStatus === "in_progress" ? "No tape playing" : "Nothing finished yet"}</p>
          )}
          <CalendarCards cards={scheduled} day={day} />
          {tasks.map((task) => (
            <TaskCard key={task.id} task={task} accent={accent} onStatusChange={onStatusChange} onPriorityChange={onPriorityChange} onDelete={onDelete} onEdit={onEdit} onStartFocus={onStartFocus} subtasks={subtasksByParent[task.id] || []} onAddSubtask={onAddSubtask} nextStatus={nextStatus} prevStatus={prevStatus} />
          ))}
        </div>
        {addingTo === columnStatus ? (
          <form onSubmit={(e) => { e.preventDefault(); onQuickAdd(columnStatus); }} className="flex items-center gap-2 mt-2">
            <Input autoFocus value={newTaskTitle} onChange={(e) => setNewTaskTitle(e.target.value)} placeholder="Task name..." className="h-8 text-sm bg-white border-black/10 text-black placeholder:text-black/40" onBlur={() => { if (!newTaskTitle) setAddingTo(null); }} />
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onOpenDetails()} className="h-8 px-2 shrink-0 text-xs text-black/50 hover:text-black/80 whitespace-nowrap transition-colors" title="Add with details">Details</button>
            <Button size="sm" type="submit" className="h-8 px-2" disabled={!newTaskTitle.trim()}><Plus className="w-3 h-3" /></Button>
          </form>
        ) : (
          <motion.button onClick={() => { setAddingTo(columnStatus); setNewTaskTitle(""); }} whileHover={micro.reduce ? undefined : { scale: 1.01 }} whileTap={micro.reduce ? undefined : { scale: 0.98 }} transition={SPRING} className="h-10 mt-2 border-2 border-dashed border-black/10 flex rounded-xl justify-center items-center gap-2 text-black/40 text-xs font-medium hover:bg-black/[0.03] hover:border-black/15 hover:text-black/60 transition-all w-full">
            <Plus className="w-3.5 h-3.5" /> Add a task
          </motion.button>
        )}
      </div>
    </div>
  );
}

// Left-edge accent colour per priority, so priority reads at a glance on the board.
const PRIORITY_HEX: Record<string, string> = {
  urgent: "#ef4444", // red-500
  high: "#f97316",   // orange-500
  medium: "#eab308", // yellow-500
  low: "#9ca3af",    // gray-400
};

function TaskCard({ task, accent, onStatusChange, onDelete, onPriorityChange, onEdit, onStartFocus, subtasks, onAddSubtask, nextStatus, prevStatus }: { task: Task; accent: string; onStatusChange: (t: Task, s: string) => void; onDelete: (t: Task) => void; onPriorityChange: (t: Task, p: string) => void; onEdit: (t: Task) => void; onStartFocus: (t: Task) => void; subtasks: Task[]; onAddSubtask: (parent: Task, title: string) => void; nextStatus: string | null; prevStatus: string | null; }) {
  const isDone = task.status === "done";
  const calendarHref = taskCalendarHref(task);
  const priorities = ["low", "medium", "high", "urgent"];
  const micro = useMicro();
  const [subInput, setSubInput] = useState("");
  const [addingSub, setAddingSub] = useState(false);
  const doneSubs = subtasks.filter((s) => s.status === "done").length;
  return (
    <motion.div
      initial={micro.reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: isDone ? 0.5 : 1, y: 0 }}
      whileHover={micro.reduce ? undefined : { y: -2, scale: 1.015 }}
      transition={SPRING}
      draggable
      // Native HTML5 drag — motion's onDragStart is gesture-typed, so cast to preserve the existing drag payload.
      onDragStart={(e: unknown) => { const ev = e as React.DragEvent<HTMLDivElement>; ev.dataTransfer.setData("text/plain", task.id); ev.dataTransfer.effectAllowed = "move"; }}
      className={`group task-card relative overflow-hidden p-3 pl-4 rounded-xl bg-white border border-black/5 shadow-sm hover:shadow-md hover:bg-white cursor-grab active:cursor-grabbing ${isDone ? "opacity-50" : ""}`}
    >
      {/* Priority accent bar — colour-coded so priority is obvious on the board. */}
      <span
        className="absolute left-0 top-0 bottom-0 w-1.5"
        style={{ background: PRIORITY_HEX[task.priority] || PRIORITY_HEX.medium }}
        aria-hidden="true"
      />
      <div className="flex items-start gap-2">
        <button aria-label={`${isDone ? "Reopen" : nextStatus === "done" ? "Complete" : "Start"} ${task.title}`} onClick={() => { if (isDone && prevStatus) onStatusChange(task, prevStatus); else if (nextStatus) onStatusChange(task, nextStatus); }} className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${isDone ? "border-transparent text-white" : "border-black/25 hover:border-black/50"}`} style={isDone ? { backgroundColor: accent } : undefined}>
          {isDone && <Check className="w-3 h-3" />}
        </button>
        <div className="flex-1 min-w-0">
          <button id={"task-title-" + task.id} onClick={() => onEdit(task)}
            className="text-left w-full rounded-md [overflow-wrap:anywhere] focus:ring-2 focus:ring-violet-600 focus:ring-offset-1">
            <p className={`text-sm font-medium leading-tight line-clamp-2 ${isDone ? "line-through text-black/40" : "text-black"}`}>{task.title}</p>
          </button>
          {task.dueDate && isOverdue(task) && (
            <span className="inline-block mt-1 rounded-full bg-red-50 text-red-800 px-2 py-0.5 text-xs font-medium">
              Overdue · {taskDay(task.dueDate)} {taskTime(task.dueDate)}
            </span>
          )}
          <div className="flex flex-wrap items-center justify-between gap-1 mt-2.5">
            <div className="flex items-center gap-1.5">
              {calendarHref && (
                <Link href={calendarHref} prefetch={false} draggable={false}
                  aria-label={"Open " + task.title + " in Calendar"}
                  className="inline-flex items-center gap-1 min-h-11 rounded-md px-1.5 text-xs font-medium text-violet-800 hover:underline focus-visible:ring-2 focus-visible:ring-violet-600">
                  <CalendarDays aria-hidden="true" className="size-4" /> Calendar
                </Link>
              )}
              {task.hours && <span className="text-[11px] text-black/35">{Math.round(task.hours * 60)} min</span>}
              {task.recurrence && <RotateCcw className="w-3 h-3 text-black/30" />}
              <button aria-label={`Change priority for ${task.title}, currently ${task.priority}`} onClick={() => { const idx = priorities.indexOf(task.priority); onPriorityChange(task, priorities[(idx + 1) % priorities.length]); }} className="grid size-8 place-items-center hover:opacity-70"><PriorityDot priority={task.priority} /></button>
            </div>
            <div className="flex items-center gap-1 [@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
              {!isDone && <button aria-label={"Focus on " + task.title} onClick={() => onStartFocus(task)} className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-black/5 transition-colors" title="Start focus"><Play className="w-3.5 h-3.5 text-black/50" /></button>}
              <button onClick={() => onDelete(task)} aria-label={`Delete ${task.title}`} className="w-7 h-7 flex items-center justify-center rounded-full bg-black/5 text-black/40 hover:bg-red-50 hover:text-red-500 transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          </div>
        </div>
      </div>

      {/* Subtasks — nested under the parent with a done/total count. */}
      <div className="mt-2 space-y-1">
        {subtasks.length > 0 && (
          <>
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-black/40 uppercase tracking-wide border-t border-black/5 pt-2">
              Subtasks <span className="text-black/30">{doneSubs}/{subtasks.length}</span>
            </div>
            {subtasks.map((st) => {
              const stDone = st.status === "done";
              const href = taskCalendarHref(st);
              return (
                <div key={st.id} className="flex items-center gap-1.5 group/sub">
                  <button onClick={() => onStatusChange(st, stDone ? "todo" : "done")} aria-label={`${stDone ? "Reopen" : "Complete"} ${st.title}`} className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${stDone ? "border-transparent bg-green-500 text-white" : "border-black/25 hover:border-black/50"}`}>
                    {stDone && <Check className="w-2.5 h-2.5" />}
                  </button>
                  <button id={"task-title-" + st.id} onClick={() => onEdit(st)}
                    className={`text-sm text-left flex-1 min-w-0 min-h-11 [overflow-wrap:anywhere] rounded-md focus:ring-2 focus:ring-violet-600 ${stDone ? "line-through text-black/60" : "text-black/80"}`}>
                    {st.title}
                    {st.dueDate && task.dueDate && taskDay(st.dueDate) !== taskDay(task.dueDate) && (
                      <span className="block text-xs text-violet-800">{taskDay(st.dueDate)}</span>
                    )}
                  </button>
                  {href && (
                    <Link prefetch={false} draggable={false} href={href} aria-label={"Open " + st.title + " in Calendar"}
                      className="grid size-11 shrink-0 place-items-center rounded-lg text-violet-800 hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-600">
                      <CalendarDays aria-hidden="true" className="size-4" />
                    </Link>
                  )}
                  <button onClick={() => onDelete(st)} aria-label={`Delete ${st.title}`} className="w-5 h-5 flex items-center justify-center rounded-full text-black/30 hover:text-red-500 [@media(hover:hover)]:opacity-0 group-hover/sub:opacity-100 group-focus-within/sub:opacity-100 transition-opacity"><Trash2 className="w-3 h-3" /></button>
                </div>
              );
            })}
          </>
        )}
        {addingSub ? (
          <form onSubmit={(e) => { e.preventDefault(); onAddSubtask(task, subInput); setSubInput(""); setAddingSub(false); }} className="flex items-center gap-1.5 pt-0.5">
            <Input aria-label={"New subtask for " + task.title} autoFocus value={subInput} onChange={(e) => setSubInput(e.target.value)} placeholder="Subtask..." className="h-7 text-xs bg-white border-black/10 text-black placeholder:text-black/40" onBlur={() => { if (!subInput) setAddingSub(false); }} />
            <Button aria-label="Add subtask" size="sm" type="submit" className="h-9 px-2" disabled={!subInput.trim()}><Plus className="w-3 h-3" /></Button>
          </form>
        ) : (
          <button onClick={() => setAddingSub(true)} className={`flex items-center gap-1 text-[11px] text-black/35 hover:text-black/60 transition-all ${subtasks.length === 0 ? "[@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100" : "pt-0.5"}`}><Plus className="w-3 h-3" /> Subtask</button>
        )}
      </div>
    </motion.div>
  );
}

function AddTaskForm({ onSaved, defaultDate, defaultTitle = "" }: { onSaved: (day:string) => void; defaultDate: string; defaultTitle?: string }) {
  const [form, setForm] = useState({ title: defaultTitle, description: "", dueDate: defaultDate, time:"", priority: "medium", hours: "", recurrence: "" });
  const [saving, setSaving] = useState(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    try {
      const res = await fetch("/api/tasks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, dueDate:taskInstant(form.dueDate,form.time), hours: form.hours ? parseFloat(form.hours) : null, recurrence: form.recurrence || null }) });
      if (!res.ok) throw new Error();
      if (form.recurrence) {
        await generateRepeats().catch(() => toast.error("Task saved. Reopen Tasks to retry its repeats."));
      }
      toast.success("Task created"); onSaved(form.dueDate);
    } catch { toast.error("Failed to create task"); } finally { setSaving(false); }
  };
  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div><label className="text-sm font-medium">Title *</label><Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="What needs to be done?" /></div>
      <div><label className="text-sm font-medium">Description</label><textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Optional details..." className="w-full h-20 border rounded-md px-3 py-2 text-sm bg-background resize-none focus:outline-none focus:ring-2 focus:ring-ring" /></div>
      <div><div className="flex items-center justify-between"><label className="text-sm font-medium">Due date</label>{form.dueDate && <button type="button" onClick={() => setForm({ ...form, dueDate: "" })} className="text-xs text-muted-foreground hover:text-foreground">Clear</button>}</div><Input type="date" required={!!form.recurrence} aria-label="Due date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></div>
      {form.dueDate && <label className="text-sm font-medium">Due time (optional)<Input type="time" value={form.time} onChange={e=>setForm({...form,time:e.target.value})}/></label>}
      <div className="grid grid-cols-2 gap-3"><div><label className="text-sm font-medium">Priority</label><select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="w-full h-10 border rounded-md px-3 text-sm bg-background">{TASK_PRIORITIES.map((p) => <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>)}</select></div><div><label className="text-sm font-medium">Hours</label><Input type="number" step="any" min="0" max="24" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} placeholder="e.g. 2" /></div></div>
      <div><label className="text-sm font-medium">Repeat</label><select value={form.recurrence} onChange={(e) => setForm({ ...form, recurrence: e.target.value })} className="w-full h-10 border rounded-md px-3 text-sm bg-background"><option value="">None</option><option value="daily">Daily</option><option value="weekdays">Weekdays</option><option value="weekly">Weekly</option><option value="biweekly">Biweekly</option><option value="monthly">Monthly</option></select></div>
      <Button type="submit" className="w-full" disabled={saving || !form.title}>{saving ? "Saving..." : "Create Task"}</Button>
    </form>
  );
}

function EditTaskForm({ task, onSaved, onCancel }: { task: Task; onSaved: (u: Partial<Task> & { id: string }) => void; onCancel: () => void }) {
  const [form, setForm] = useState({ title: task.title, description: task.description || "", dueDate: task.dueDate ? taskDay(task.dueDate) : "", time:task.dueDate ? taskTime(task.dueDate) : "", priority: task.priority, hours: task.hours ? String(task.hours) : "" });
  const [saving, setSaving] = useState(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    try {
      const res = await fetch("/api/tasks", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: task.id, title: form.title, description: form.description || null, dueDate: taskInstant(form.dueDate,form.time) || null, priority: form.priority, hours: form.hours ? parseFloat(form.hours) : null }) });
      if (!res.ok) throw new Error();
      toast.success("Task updated"); onSaved(await res.json());
    } catch { toast.error("Failed to update task"); } finally { setSaving(false); }
  };
  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div><label htmlFor="edit-task-title" className="text-sm font-medium">Title *</label><Input id="edit-task-title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
      <div><label htmlFor="edit-task-description" className="text-sm font-medium">Description</label><textarea id="edit-task-description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Optional details..." className="w-full h-20 border rounded-md px-3 py-2 text-sm bg-background resize-none focus:outline-none focus:ring-2 focus:ring-ring" /></div>
      <div><label className="text-sm font-medium">Due date</label><Input type="date" aria-label="Due date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></div>
      {form.dueDate && <label className="text-sm font-medium">Due time (optional)<Input type="time" value={form.time} onChange={e=>setForm({...form,time:e.target.value})}/></label>}
      <div className="grid grid-cols-2 gap-3"><div><label htmlFor="edit-task-priority" className="text-sm font-medium">Priority</label><select id="edit-task-priority" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="w-full h-10 border rounded-md px-3 text-sm bg-background">{TASK_PRIORITIES.map((p) => <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>)}</select></div><div><label htmlFor="edit-task-hours" className="text-sm font-medium">Hours</label><Input id="edit-task-hours" type="number" step="any" min="0" max="24" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} placeholder="e.g. 2" /></div></div>
      <div className="flex gap-2"><Button type="submit" className="flex-1" disabled={saving || !form.title}>{saving ? "Saving..." : "Save Changes"}</Button><Button type="button" variant="outline" onClick={onCancel}>Cancel</Button></div>
    </form>
  );
}
