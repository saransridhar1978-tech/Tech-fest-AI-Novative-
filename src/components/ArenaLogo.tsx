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
        className={`${dims} relative flex items-center justify-center rounded-xl bg-gradient-to-br from-[#F38C2B] via-[#E7D7BA] to-[#F38C2B] p-[2px] shadow-md shadow-[#1B274A]/30`}
      >
        <div className="flex h-full w-full items-center justify-center rounded-[10px] bg-[#1B274A]">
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
              fill="#E7D7BA"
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
                <stop stopColor="#F38C2B" />
                <stop offset="1" stopColor="#E7D7BA" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      </div>
      <div className="flex flex-col leading-none">
        <span
          className={`${textSize} font-black tracking-wider text-[#F5ECE0]`}
        >
          <span className="text-[#F38C2B] mr-1">AI</span>NOVATIVE
        </span>
        {size !== "sm" && (
          <span className="text-[10px] font-semibold tracking-[0.22em] text-[#E7D7BA] uppercase mt-0.5">
            Think • Create • Decode • Innovate
          </span>
        )}
      </div>
    </div>
  );
}
