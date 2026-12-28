"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { SetupFlow } from "./setup-flow";
import { closeFlow, useFlowStart, useRegisterFlowHost } from "./store";

// The home hero: shows `children` (headline + drop zone) until a song is dropped, then the setup flow in place.
export function HeroStage({ children }: { children: ReactNode }) {
  useRegisterFlowHost();
  const start = useFlowStart();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!start || !ref.current) return;
    const top = ref.current.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight * 0.4) ref.current.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [start]);

  return (
    <div ref={ref} className="scroll-mt-24">
      {start ? <SetupFlow key={start.id} source={start} onExit={closeFlow} /> : children}
    </div>
  );
}
