export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect width="48" height="48" rx="12" fill="#1C1917" />
      <path
        d="M24 8l2.2 3.1 3.7-.6 1 3.7 3.5 1.3-1 3.7 2.3 3-2.3 3 1 3.7-3.5 1.3-1 3.7-3.7-.6L24 40l-2.2-3.1-3.7.6-1-3.7-3.5-1.3 1-3.7-2.3-3 2.3-3-1-3.7 3.5-1.3 1-3.7 3.7.6L24 8z"
        fill="#F59E0B"
      />
      <circle cx="24" cy="24" r="6.5" fill="#1C1917" />
      <path
        d="M31.5 15.2a1.4 1.4 0 00-2-.3l-8.4 6.8a3.4 3.4 0 101.9 2.3l6.8-8.4a1.4 1.4 0 001.7-.4z"
        fill="#FAFAF9"
      />
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <LogoMark size={compact ? 36 : 44} />
      <div className="leading-tight">
        <div className="font-black text-[17px]">ابن عمر</div>
        <div className="text-[11px] font-semibold opacity-70">لخدمات السيارات</div>
      </div>
    </div>
  );
}
