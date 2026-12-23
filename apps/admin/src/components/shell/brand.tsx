import Image from "next/image";

export function Brand({ inverse }: { inverse?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <Image src="/logo.png" alt="" width={36} height={36} className="rounded-[10px]" priority />
      <div className="leading-tight">
        <p className={inverse ? "font-display text-[15px] font-bold text-white" : "font-display text-[15px] font-bold text-ink"}>Quantum University</p>
        <p className={inverse ? "text-xs text-[#B9C6DE]" : "text-xs text-ink-2"}>Service access · Admin</p>
      </div>
    </div>
  );
}
