// PROTOTYPE (wayfinder ticket #9, Bell and Inbox UI). Throwaway: three Inbox
// layouts on the real app layout, switched with ?variant=A|B|C. Fake data, in memory.
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import {
  Bell,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Inbox,
  MessageSquare,
  X,
} from "lucide-react";
import { cn } from "~/lib/utils";

type Kind = "reply" | "new-lessons";

type Notification = {
  id: number;
  kind: Kind;
  title: string;
  detail: string;
  target: string;
  ago: string;
  today: boolean;
  read: boolean;
};

const SEED: Notification[] = [
  {
    id: 1,
    kind: "reply",
    title: "Sam replied to your comment",
    detail: 'on "Intro to Hooks" in React Basics',
    target: "Intro to Hooks, scrolled to Sam's reply",
    ago: "12m",
    today: true,
    read: false,
  },
  {
    id: 2,
    kind: "new-lessons",
    title: "3 new lessons in React Basics",
    detail: 'Starts with "Custom Hooks"',
    target: 'the lesson "Custom Hooks"',
    ago: "3h",
    today: true,
    read: false,
  },
  {
    id: 3,
    kind: "reply",
    title: "Priya (Instructor) replied to your comment",
    detail: 'on "Joins and Indexes" in SQL for Builders',
    target: "Joins and Indexes, scrolled to Priya's reply",
    ago: "2d",
    today: false,
    read: false,
  },
  {
    id: 4,
    kind: "new-lessons",
    title: "1 new lesson in SQL for Builders",
    detail: '"Window Functions"',
    target: 'the lesson "Window Functions"',
    ago: "5d",
    today: false,
    read: true,
  },
  {
    id: 5,
    kind: "reply",
    title: "Alex replied to your comment",
    detail: 'on "Welcome" in React Basics',
    target: "Welcome, scrolled to Alex's reply",
    ago: "1w",
    today: false,
    read: true,
  },
];

function useFakeInbox() {
  const [items, setItems] = useState(SEED);
  const unread = items.filter((n) => !n.read).length;
  return {
    items,
    unread,
    open(n: Notification) {
      setItems((all) =>
        all.map((x) => (x.id === n.id ? { ...x, read: true } : x))
      );
      toast(`Would go to ${n.target}`);
    },
    markAllRead() {
      setItems((all) => all.map((x) => ({ ...x, read: true })));
    },
    clear() {
      setItems([]);
    },
    reset() {
      setItems(SEED);
    },
  };
}

type FakeInbox = ReturnType<typeof useFakeInbox>;

function KindIcon({ kind }: { kind: Kind }) {
  return kind === "reply" ? (
    <MessageSquare className="size-4" />
  ) : (
    <BookOpen className="size-4" />
  );
}

function Row({ n, inbox }: { n: Notification; inbox: FakeInbox }) {
  return (
    <button
      onClick={() => inbox.open(n)}
      className={cn(
        "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-accent",
        !n.read && "bg-primary/5"
      )}
    >
      <span className="mt-0.5 text-muted-foreground">
        <KindIcon kind={n.kind} />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block text-sm",
            n.read ? "text-muted-foreground" : "font-semibold"
          )}
        >
          {n.title}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {n.detail}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <span className="text-xs text-muted-foreground">{n.ago}</span>
        {!n.read && <span className="size-2 rounded-full bg-primary" />}
      </span>
    </button>
  );
}

function Empty() {
  return (
    <div className="px-4 py-10 text-center text-sm text-muted-foreground">
      <Inbox className="mx-auto mb-2 size-6" />
      You're all caught up.
      <div className="mt-1 text-xs">
        Replies to your comments and new lessons show up here.
      </div>
    </div>
  );
}

function CountBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold leading-4 text-primary-foreground">
      {count > 9 ? "9+" : count}
    </span>
  );
}

// A: bell icon in the sidebar header, small popover list.
function VariantA({ inbox }: { inbox: FakeInbox }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        title="Inbox"
        className="relative rounded-md p-1.5 text-sidebar-foreground/70 hover:bg-sidebar-accent"
      >
        <Bell className="size-5" />
        {inbox.unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5">
            <CountBadge count={inbox.unread} />
          </span>
        )}
      </button>
      {open && (
        <div className="absolute left-0 top-10 z-50 w-96 overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-xl">
          <div className="flex items-center justify-between border-b px-4 py-2">
            <span className="text-sm font-semibold">Inbox</span>
            <button
              onClick={inbox.markAllRead}
              className="text-xs text-primary hover:underline"
            >
              Mark all read
            </button>
          </div>
          <div className="max-h-96 divide-y overflow-y-auto">
            {inbox.items.length === 0 ? (
              <Empty />
            ) : (
              inbox.items.map((n) => <Row key={n.id} n={n} inbox={inbox} />)
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// B: "Inbox" nav item with a count, opens a full-height drawer grouped by day.
function VariantB({ inbox }: { inbox: FakeInbox }) {
  const [open, setOpen] = useState(false);
  const today = inbox.items.filter((n) => n.today);
  const earlier = inbox.items.filter((n) => !n.today);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
      >
        <Inbox className="size-4" />
        <span className="flex-1 text-left">Inbox</span>
        <CountBadge count={inbox.unread} />
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/30">
          <div className="flex h-full w-[28rem] flex-col bg-background shadow-2xl">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <span className="text-base font-semibold">Inbox</span>
              <div className="flex items-center gap-3">
                <button
                  onClick={inbox.markAllRead}
                  className="text-xs text-primary hover:underline"
                >
                  Mark all read
                </button>
                <button onClick={() => setOpen(false)} title="Close">
                  <X className="size-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto">
              {inbox.items.length === 0 && <Empty />}
              {[
                ["Today", today],
                ["Earlier", earlier],
              ].map(([label, list]) =>
                (list as Notification[]).length === 0 ? null : (
                  <div key={label as string}>
                    <div className="px-4 pb-1 pt-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {label as string}
                    </div>
                    <div className="divide-y">
                      {(list as Notification[]).map((n) => (
                        <Row key={n.id} n={n} inbox={inbox} />
                      ))}
                    </div>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// C: no bell. Unread items show as a "What's new" strip on top of every page.
function VariantC({ inbox }: { inbox: FakeInbox }) {
  const unread = inbox.items.filter((n) => !n.read);
  if (unread.length === 0) return null;
  return (
    <div className="border-b bg-primary/5 px-6 py-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          What's new for you
        </span>
        <button
          onClick={inbox.markAllRead}
          className="text-xs text-primary hover:underline"
        >
          Dismiss all
        </button>
      </div>
      <div className="flex gap-3 overflow-x-auto">
        {unread.map((n) => (
          <button
            key={n.id}
            onClick={() => inbox.open(n)}
            className="flex w-72 shrink-0 items-start gap-3 rounded-lg border bg-background p-3 text-left shadow-sm hover:border-primary"
          >
            <span className="mt-0.5 text-primary">
              <KindIcon kind={n.kind} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{n.title}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {n.detail} · {n.ago}
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

const VARIANTS = [
  { key: "A", name: "Bell + popover" },
  { key: "B", name: "Inbox nav + drawer" },
  { key: "C", name: "What's new strip" },
];

export function usePrototypeInbox() {
  const [params] = useSearchParams();
  const variant = params.get("variant") ?? "A";
  const inbox = useFakeInbox();
  return {
    variant,
    inbox,
    sidebarHeader: variant === "A" ? <VariantA inbox={inbox} /> : null,
    sidebarNav: variant === "B" ? <VariantB inbox={inbox} /> : null,
    mainTop: variant === "C" ? <VariantC inbox={inbox} /> : null,
  };
}

export function PrototypeSwitcher({ inbox }: { inbox: FakeInbox }) {
  const [params, setParams] = useSearchParams();
  const current = params.get("variant") ?? "A";
  const index = Math.max(
    0,
    VARIANTS.findIndex((v) => v.key === current)
  );

  function go(step: number) {
    const next = VARIANTS[(index + step + VARIANTS.length) % VARIANTS.length];
    const p = new URLSearchParams(params);
    p.set("variant", next.key);
    setParams(p, { replace: true, preventScrollReset: true });
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, [contenteditable]")) return;
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (process.env.NODE_ENV === "production") return null;

  return (
    <div className="fixed bottom-4 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-full bg-black px-3 py-1.5 text-sm text-white shadow-2xl ring-2 ring-yellow-400">
      <button onClick={() => go(-1)} title="Previous variant">
        <ChevronLeft className="size-4" />
      </button>
      <span className="min-w-44 text-center font-medium">
        {VARIANTS[index].key} ({VARIANTS[index].name})
      </span>
      <button onClick={() => go(1)} title="Next variant">
        <ChevronRight className="size-4" />
      </button>
      <span className="mx-1 h-4 w-px bg-white/30" />
      <button onClick={inbox.clear} className="text-xs text-yellow-300">
        empty
      </button>
      <button onClick={inbox.reset} className="text-xs text-yellow-300">
        reset
      </button>
    </div>
  );
}
