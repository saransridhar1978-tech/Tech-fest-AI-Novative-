"use client";

export function ArenaLogo({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const dims =
    size === "sm"
      ? "h-8 w-8"
      : size === "lg"
      ? "h-14 w-14"
      : "h-10 w-10";
  const textSize =
    size === "sm"
      ? "text-lg"
      : size === "lg"
      ? "text-3xl sm:text-4xl"
      : "text-xl";

  return (
    <div className="inline-flex items-center gap-3 select-none">
      <div
        className={`${dims} relative flex items-center justify-center rounded-xl bg-gradient-to-br from-purple-600 via-indigo-600 to-cyan-500 p-[2px] shadow-lg shadow-purple-500/30`}
      >
        <div className="flex h-full w-full items-center justify-center rounded-[10px] bg-[#050816]">
          <svg
            viewBox="0 0 36 36"
            className="h-2/3 w-2/3"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M18 3L31 10.5V25.5L18 33L5 25.5V10.5L18 3Z"
              stroke="url(#arenaGrad)"
              strokeWidth="2.4"
            />
            <path
              d="M18 9L25 24H21.2L19.8 20.5H16.2L14.8 24H11L18 9ZM18 14.2L16.9 17.5H19.1L18 14.2Z"
              fill="#e2e8f0"
            />
            <defs>
              <linearGradient
                id="arenaGrad"
                x1="5"
                y1="3"
                x2="31"
                y2="33"
                gradientUnits="userSpaceOnUse"
              >
                <stop stopColor="#a855f7" />
                <stop offset="1" stopColor="#22d3ee" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      </div>
      <div className="flex flex-col leading-none">
        <span
          className={`${textSize} font-bold tracking-wider bg-gradient-to-r from-white via-purple-200 to-cyan-300 bg-clip-text text-transparent`}
        >
          AI NOVATIVE
        </span>
        {size !== "sm" && (
          <span className="text-[10px] font-medium tracking-[0.22em] text-purple-300/80 uppercase mt-0.5">
            Think • Create • Innovate • Conquer
          </span>
        )}
      </div>
    </div>
  );
}
