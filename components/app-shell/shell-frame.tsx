"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useMessages } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { ShellIcon, type ShellIconName } from "./icons";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

// Present when an AppShell is already mounted higher up, so nested shells render only their children.
const MountedCtx = createContext(false);
// Per sidebar instance: the desktop rail can be collapsed, the mobile drawer never is.
const SidebarCtx = createContext({ collapsed: false, onNavigate: () => {} });

type NavKey = "dashboard" | "newVideo" | "fonts" | "projects" | "media" | "exports" | "guide";
type NavItem = { key: NavKey; href: string; icon: ShellIconName; match: string[] };

const NAV: { section: "create" | "library" | "help"; items: NavItem[] }[] = [
  {
    section: "create",
    items: [
      { key: "dashboard", href: "/dashboard", icon: "dashboard", match: ["/dashboard"] },
      { key: "newVideo", href: "/studio/new", icon: "newVideo", match: ["/studio/new"] },
      { key: "fonts", href: "/fonts", icon: "fonts", match: ["/fonts"] },
    ],
  },
  {
    section: "library",
    items: [
      { key: "projects", href: "/projects", icon: "projects", match: ["/projects", "/batch", "/editor"] },
      { key: "media", href: "/media", icon: "media", match: ["/media"] },
      { key: "exports", href: "/exports", icon: "exports", match: ["/exports"] },
    ],
  },
  { section: "help", items: [{ key: "guide", href: "/guide", icon: "guide", match: ["/guide"] }] },
];

const STORE_EVENT = "0db:sidebar";
function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(STORE_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(STORE_EVENT, cb);
  };
}
function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function ShellFrame(props: { header: ReactNode; plan: ReactNode; defaultCollapsed: boolean; children: ReactNode }) {
  const mounted = useContext(MountedCtx);
  if (mounted) return <>{props.children}</>;
  return <Frame {...props} />;
}

function Frame({
  header,
  plan,
  defaultCollapsed,
  children,
}: {
  header: ReactNode;
  plan: ReactNode;
  defaultCollapsed: boolean;
  children: ReactNode;
}) {
  const m = useMessages("app");
  // Pages that want room (editor) start collapsed and remember their own choice.
  const key = defaultCollapsed ? "0db.sidebar.compact" : "0db.sidebar";
  const stored = useSyncExternalStore(subscribe, () => readStored(key), () => null);
  const collapsed = stored === null ? defaultCollapsed : stored === "1";
  const [drawer, setDrawer] = useState(false);

  const toggle = useCallback(() => {
    try {
      localStorage.setItem(key, collapsed ? "0" : "1");
    } catch {}
    window.dispatchEvent(new Event(STORE_EVENT));
  }, [key, collapsed]);

  return (
    <MountedCtx.Provider value={true}>
      <div className="flex min-h-full flex-1 flex-col">
        {header}
        <div className="mx-auto flex w-full max-w-[1600px] flex-1 items-start gap-4 px-3 pb-6 sm:px-4 lg:gap-5">
          <aside
            aria-label={m.shell.sidebar}
            className={cx(
              "sticky top-[var(--app-header-h)] hidden h-[calc(100dvh-var(--app-header-h)-1.5rem)] shrink-0 transition-[width] duration-200 ease-out md:flex",
              collapsed ? "w-[68px]" : "w-[232px]",
            )}
          >
            <SidebarCtx.Provider value={{ collapsed, onNavigate: noop }}>
              <SidebarCard plan={plan} onToggle={toggle} />
            </SidebarCtx.Provider>
          </aside>
          <main className="flex min-h-[calc(100dvh-var(--app-header-h)-1.5rem)] min-w-0 flex-1 flex-col">
            <div className="mb-3 flex md:hidden">
              <button
                type="button"
                onClick={() => setDrawer(true)}
                aria-expanded={drawer}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-line/50 bg-card px-4 text-[13px] font-medium text-ink shadow-sm"
              >
                <ShellIcon name="sidebar" className="h-4 w-4 rtl:-scale-x-100" />
                {m.shell.open}
              </button>
            </div>
            {children}
          </main>
        </div>
        {drawer && <Drawer plan={plan} onClose={() => setDrawer(false)} />}
      </div>
    </MountedCtx.Provider>
  );
}

function noop() {}

function Drawer({ plan, onClose }: { plan: ReactNode; onClose: () => void }) {
  const m = useMessages("app");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal aria-label={m.shell.sidebar}>
      <button type="button" aria-label={m.shell.close} onClick={onClose} className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" />
      <div className="absolute inset-y-0 start-0 flex w-[min(300px,86vw)] p-3">
        <SidebarCtx.Provider value={{ collapsed: false, onNavigate: onClose }}>
          <SidebarCard plan={plan} onToggle={onClose} drawer />
        </SidebarCtx.Provider>
      </div>
    </div>
  );
}

function SidebarCard({ plan, onToggle, drawer = false }: { plan: ReactNode; onToggle: () => void; drawer?: boolean }) {
  const m = useMessages("app");
  const { collapsed } = useContext(SidebarCtx);
  const label = drawer ? m.shell.close : collapsed ? m.shell.expand : m.shell.collapse;
  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-[24px] border border-line/50 bg-card p-2.5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className={cx("flex", collapsed ? "justify-center" : "justify-end")}>
        <button
          type="button"
          onClick={onToggle}
          aria-label={label}
          title={label}
          className="grid size-10 place-items-center rounded-xl text-muted transition hover:bg-card-3 hover:text-ink"
        >
          <ShellIcon name={drawer ? "close" : "sidebar"} className="h-[18px] w-[18px] rtl:-scale-x-100" />
        </button>
      </div>
      <nav className="mt-1 flex-1 overflow-y-auto overflow-x-hidden">
        <Suspense fallback={<NavList active={null} />}>
          <ActiveNavList />
        </Suspense>
      </nav>
      <div className="mt-2">{plan}</div>
    </div>
  );
}

function ActiveNavList() {
  // The proxy rewrites /x to /<lang>/x; strip it so server and client agree.
  const path = (usePathname() ?? "").replace(/^\/(en|he)(?=\/|$)/, "") || "/";
  let active: NavKey | null = null;
  let best = 0;
  for (const g of NAV)
    for (const it of g.items)
      for (const mt of it.match)
        if ((path === mt || path.startsWith(`${mt}/`)) && mt.length > best) {
          active = it.key;
          best = mt.length;
        }
  return <NavList active={active} />;
}

function NavList({ active }: { active: NavKey | null }) {
  const m = useMessages("app");
  const { collapsed, onNavigate } = useContext(SidebarCtx);
  return (
    <div className="space-y-4">
      {NAV.map((g) => (
        <div key={g.section}>
          {collapsed ? (
            <div className="mx-3 mb-2 border-t border-line/30 first:hidden" aria-hidden />
          ) : (
            <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-placeholder">
              {m.shell.sections[g.section]}
            </p>
          )}
          <ul className="space-y-0.5">
            {g.items.map((it) => {
              const isActive = active === it.key;
              const text = m.shell.items[it.key];
              return (
                <li key={it.key}>
                  <Link
                    href={it.href}
                    onClick={onNavigate}
                    aria-current={isActive ? "page" : undefined}
                    aria-label={collapsed ? text : undefined}
                    title={collapsed ? text : undefined}
                    className={cx(
                      "flex h-10 items-center gap-3 rounded-xl text-[14px] font-medium transition",
                      collapsed ? "justify-center px-0" : "px-3",
                      isActive ? "bg-card-2 text-ink" : "text-ink-2 hover:bg-card-3 hover:text-ink",
                    )}
                  >
                    <ShellIcon name={it.icon} className="h-[18px] w-[18px] shrink-0" />
                    {!collapsed && <span className="truncate">{text}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

export type SidebarPlanState =
  | { kind: "guest" }
  | { kind: "free" }
  | { kind: "paid"; plan: "artist" | "pro"; remaining: number; limit: number };

export function SidebarPlanView({ state }: { state: SidebarPlanState }) {
  const m = useMessages("app").shell.plan;
  const plans = useMessages("pricing").plans;
  const { collapsed, onNavigate } = useContext(SidebarCtx);

  if (state.kind === "guest") {
    return collapsed ? (
      <Link
        href="/auth/login"
        onClick={onNavigate}
        title={m.signIn}
        aria-label={m.signIn}
        className="mx-auto grid size-11 place-items-center rounded-2xl bg-ink text-white transition hover:bg-black"
      >
        <ShellIcon name="user" />
      </Link>
    ) : (
      <div className="rounded-[18px] bg-card-3 p-4">
        <p className="text-sm font-semibold text-ink">{m.guestTitle}</p>
        <p className="mt-1 text-xs leading-relaxed text-muted">{m.guestBody}</p>
        <Link
          href="/auth/login"
          onClick={onNavigate}
          className="mt-3 inline-flex h-9 w-full items-center justify-center rounded-full bg-ink text-xs font-semibold uppercase tracking-[0.12em] text-white transition hover:bg-black"
        >
          {m.signIn}
        </Link>
      </div>
    );
  }

  if (state.kind === "free") {
    return collapsed ? (
      <Link
        href="/pricing"
        onClick={onNavigate}
        title={`${m.free} · ${m.exportWithPlan}`}
        aria-label={`${m.free} · ${m.exportWithPlan}`}
        className="mx-auto grid size-11 place-items-center rounded-2xl bg-[#ffe45c] text-ink transition hover:brightness-95"
      >
        <ShellIcon name="lock" />
      </Link>
    ) : (
      <Link
        href="/pricing"
        onClick={onNavigate}
        className="group block rounded-[18px] bg-[#ffe45c] p-4 text-ink transition hover:brightness-[0.97]"
      >
        <span className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold">{m.free}</span>
          <span className="rounded-full bg-ink px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-[#ffe45c]">
            {m.limited}
          </span>
        </span>
        <span className="mt-2 flex items-center gap-1 text-[13px] font-medium">
          {m.exportWithPlan}
          <ShellIcon name="chevron" className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" />
        </span>
      </Link>
    );
  }

  const used = Math.max(0, state.limit - state.remaining);
  const pct = state.limit > 0 ? Math.min(100, Math.round((used / state.limit) * 100)) : 100;
  return collapsed ? (
    <Link
      href="/account"
      onClick={onNavigate}
      title={fmt(m.exportsLeft, { n: state.remaining, limit: state.limit })}
      aria-label={`${plans[state.plan]} · ${fmt(m.exportsLeft, { n: state.remaining, limit: state.limit })}`}
      className="mx-auto grid size-11 place-items-center rounded-2xl bg-ink text-[13px] font-semibold tabular-nums text-white"
    >
      {state.remaining}
    </Link>
  ) : (
    <Link href="/account" onClick={onNavigate} className="block rounded-[18px] bg-card-3 p-4 transition hover:bg-card-2">
      <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink">{plans[state.plan]}</span>
      <span className="mt-1 block text-xs text-muted">{fmt(m.exportsLeft, { n: state.remaining, limit: state.limit })}</span>
      <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-card">
        <span className="block h-full rounded-full bg-ink" style={{ width: `${pct}%` }} />
      </span>
    </Link>
  );
}
