"use client";

import { useEffect, useRef } from "react";

export function AiArenaBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const isMobile = width < 768;
    const nodeCount = isMobile
      ? 16
      : Math.min(38, Math.max(20, Math.floor(width / 40)));

    const nodes = Array.from({ length: nodeCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.3,
      vy: (Math.random() - 0.5) * 0.3,
      r: Math.random() * 1.8 + 1.1,
    }));

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener("resize", handleResize);

    const draw = () => {
      animationId = requestAnimationFrame(draw);
      if (document.visibilityState === "hidden") return;

      ctx.clearRect(0, 0, width, height);
      const isLight = document.documentElement.dataset.theme === "light";

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        n.x += n.vx;
        n.y += n.vy;

        if (n.x < 0 || n.x > width) n.vx *= -1;
        if (n.y < 0 || n.y > height) n.vy *= -1;

        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = isLight
          ? "rgba(27, 39, 74, 0.24)"
          : "rgba(243, 140, 43, 0.34)";
        ctx.fill();

        for (let j = i + 1; j < nodes.length; j++) {
          const m = nodes[j];
          const dx = n.x - m.x;
          const dy = n.y - m.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 145) {
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(m.x, m.y);
            const alpha = (1 - dist / 145) * (isLight ? 0.12 : 0.16);
            ctx.strokeStyle = `rgba(27, 39, 74, ${alpha})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }
    };

    draw();
    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  return (
    <div className="arena-void-bg pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-gradient-to-br from-[#E7D7BA] via-[#EFE2CB] to-[#DEC8A2]">
      <div className="cyber-grid absolute inset-0 opacity-75" />
      <div className="animate-float-slow absolute -top-44 -left-36 h-[520px] w-[520px] rounded-full bg-[#F38C2B]/14 blur-[130px]" />
      <div className="animate-float-slow absolute top-1/3 -right-32 h-[480px] w-[480px] rounded-full bg-[#1B274A]/12 blur-[130px]" />
      <div className="absolute -bottom-44 left-1/3 h-[440px] w-[440px] rounded-full bg-[#F38C2B]/12 blur-[125px]" />
      <canvas ref={canvasRef} className="absolute inset-0 opacity-85" />
    </div>
  );
}
