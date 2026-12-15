"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import {
  ArenaSculptureFallback,
  type SculptureVariant,
} from "./ArenaSculptureFallback";

const LazySculptureCanvas = dynamic(() => import("./ArenaSculptureScene"), {
  ssr: false,
  loading: () => <ArenaSculptureFallback className="h-full w-full" />,
});

function detectWebGLSupport(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      canvas.getContext("webgl2") || canvas.getContext("webgl")
    );
  } catch {
    return false;
  }
}

export function Arena3DStage({
  variant = "organic_torus",
  className = "h-64 w-full",
  interactive = true,
}: {
  variant?: SculptureVariant;
  className?: string;
  interactive?: boolean;
}) {
  const [canRenderWebGL, setCanRenderWebGL] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setReducedMotion(media.matches);
      setCanRenderWebGL(!media.matches && detectWebGLSupport());
    };
    const frame = requestAnimationFrame(sync);
    media.addEventListener?.("change", sync);
    return () => {
      cancelAnimationFrame(frame);
      media.removeEventListener?.("change", sync);
    };
  }, []);

  if (!canRenderWebGL || reducedMotion) {
    return (
      <ArenaSculptureFallback
        variant={variant}
        className={className}
        reducedMotion={reducedMotion}
      />
    );
  }

  return (
    <div className={`relative ${className}`}>
      <LazySculptureCanvas
        variant={variant}
        className="h-full w-full"
        interactive={interactive}
      />
    </div>
  );
}
