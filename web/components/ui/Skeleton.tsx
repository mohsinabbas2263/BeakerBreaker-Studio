/**
 * Loading shapes. Each one has the size and place of what is coming, so a page opens at
 * once and nothing jumps when the data arrives. Use the one that matches the page.
 */
type Box = { className?: string; style?: React.CSSProperties };

export function Bone({ className = "", style }: Box) {
  return <span aria-hidden className={`bone block rounded-xl ${className}`} style={style} />;
}

/** Wraps a loading shape: one calm message for a screen reader, not twenty empty boxes. */
export function Loading({ label = "Loading", className = "", children }: { label?: string; className?: string; children: React.ReactNode }) {
  return <div role="status" className={className}><span className="sr-only">{label}</span>{children}</div>;
}

const times = (n: number) => Array.from({ length: n }, (_, i) => i);
const card = "bg-white rounded-card shadow-card";

export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <Loading label="Loading experiments" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {times(count).map(i => (
        <div key={i} className={`${card} overflow-hidden`}>
          <div className="p-5 flex items-center gap-3 bg-sky">
            <Bone className="w-11 h-11 !rounded-2xl" />
            <div className="flex-1 space-y-2"><Bone className="h-4 w-3/4" /><Bone className="h-3 w-1/3" /></div>
          </div>
          <div className="px-4 py-3 flex items-center gap-3"><Bone className="h-6 w-14 !rounded-full" /><Bone className="h-3 w-14" /><Bone className="h-3 w-12 ml-auto" /></div>
        </div>
      ))}
    </Loading>
  );
}

export function ListSkeleton({ rows = 5, avatar = true, label }: { rows?: number; avatar?: boolean; label?: string }) {
  return (
    <Loading label={label} className="flex flex-col gap-2.5">
      {times(rows).map(i => (
        <div key={i} className={`${card} flex items-center gap-3 p-4`}>
          {avatar && <Bone className="w-10 h-10 !rounded-full flex-shrink-0" />}
          <div className="flex-1 space-y-2"><Bone className="h-4" style={{ width: `${68 - (i % 3) * 12}%` }} /><Bone className="h-3 w-2/5" /></div>
          <Bone className="h-4 w-12" />
        </div>
      ))}
    </Loading>
  );
}

export function DetailSkeleton() {
  return (
    <Loading label="Loading the experiment" className="p-4 md:p-6 max-w-2xl mx-auto space-y-5">
      <Bone className="h-4 w-28" />
      <div className="rounded-[28px] p-6 bg-[#d8eefb] space-y-3">
        <Bone className="w-14 h-14 !rounded-2xl" /><Bone className="h-6 w-2/3" /><Bone className="h-4 w-1/4" />
        <div className="flex gap-2 pt-2"><Bone className="h-6 w-16 !rounded-full" /><Bone className="h-6 w-16 !rounded-full" /><Bone className="h-6 w-14 !rounded-full" /></div>
      </div>
      <div className={`${card} p-4 space-y-2.5`}><Bone className="h-3 w-20" /><Bone className="h-5 w-3/5" /></div>
      <div className={`${card} p-4 space-y-4`}>
        <Bone className="h-3 w-16" />
        {times(5).map(i => <div key={i} className="flex gap-3"><Bone className="w-7 h-7 !rounded-full flex-shrink-0" /><div className="flex-1 space-y-2"><Bone className="h-4 w-2/5" /><Bone className="h-3 w-4/5" /></div></div>)}
      </div>
      <Bone className="h-14 !rounded-card" />
    </Loading>
  );
}

export function ProfileSkeleton() {
  return (
    <Loading label="Loading your profile" className="p-4 md:p-6 max-w-lg mx-auto">
      <div className="rounded-card shadow-card p-6 mb-5 bg-[#d8eefb] flex flex-col items-center gap-3"><Bone className="w-24 h-24 !rounded-full" /><Bone className="h-6 w-40" /><Bone className="h-4 w-24" /></div>
      <div className="grid grid-cols-2 gap-3">
        {times(5).map(i => <div key={i} className={`${card} p-4 flex flex-col items-center gap-2`}><Bone className="w-8 h-8" /><Bone className="h-5 w-16" /><Bone className="h-3 w-20" /></div>)}
      </div>
    </Loading>
  );
}

export function QuizSkeleton() {
  return (
    <Loading label="Loading the questions" className="p-4 md:p-6 max-w-2xl mx-auto space-y-4">
      <Bone className="h-6 w-1/2" /><Bone className="h-2.5 !rounded-full" />
      {times(3).map(i => <div key={i} className={`${card} p-4 space-y-2.5`}><Bone className="h-4 w-4/5 mb-3" />{times(4).map(k => <Bone key={k} className="h-11 !rounded-2xl" />)}</div>)}
    </Loading>
  );
}

/** Teacher tables and dashboards: a heading row, tiles, then lines. */
export function BoardSkeleton({ tiles = 0, rows = 6 }: { tiles?: number; rows?: number }) {
  return (
    <Loading label="Loading your class" className="space-y-4">
      {tiles > 0 && <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{times(tiles).map(i => <div key={i} className={`${card} p-4 space-y-2.5`}><Bone className="h-3 w-1/2" /><Bone className="h-8 w-16" /></div>)}</div>}
      <div className={`${card} p-4 space-y-4`}>
        {times(rows).map(i => <div key={i} className="flex items-center gap-3"><Bone className="w-9 h-9 !rounded-full flex-shrink-0" /><Bone className="h-4 flex-1" style={{ maxWidth: `${46 - (i % 3) * 8}%` }} /><Bone className="h-4 w-16 ml-auto" /><Bone className="h-4 w-12 hidden sm:block" /></div>)}
      </div>
    </Loading>
  );
}

/** The page frame before the signed-in user is known: sidebar, top bar and room for the page. */
export function ShellSkeleton() {
  return (
    <Loading label="Opening the lab" className="min-h-screen">
      <div className="hidden md:flex fixed inset-y-0 left-0 w-[260px] bg-white border-r-2 border-blue/20 p-4 flex-col gap-4">
        <div className="flex items-center gap-2 pb-3 border-b-2 border-black/5"><Bone className="w-10 h-12" /><div className="space-y-2 flex-1"><Bone className="h-4 w-28" /><Bone className="h-3 w-14" /></div></div>
        <Bone className="h-[72px] !rounded-[18px]" />
        {times(6).map(i => <div key={i} className="flex items-center gap-3 px-3.5 py-2"><Bone className="w-6 h-6" /><Bone className="h-4" style={{ width: 70 + (i % 3) * 22 }} /></div>)}
      </div>
      <div className="md:hidden h-[62px] bg-white border-b-2 border-blue/20 flex items-center gap-3 px-3.5"><Bone className="w-10 h-10" /><Bone className="h-4 w-32" /><Bone className="h-8 w-16 !rounded-full ml-auto" /></div>
      <div className="md:ml-[260px] p-4 md:p-6 max-w-2xl mx-auto space-y-5">
        <Bone className="h-7 w-1/2" />
        <div className="grid grid-cols-2 gap-3">{times(2).map(i => <Bone key={i} className="h-28 !rounded-card" />)}</div>
        {times(3).map(i => <Bone key={i} className="h-[76px] !rounded-card" />)}
      </div>
    </Loading>
  );
}

/** The lab bench in outline while the 3D one is built. `panel` is off when real text is already shown. */
export function LabSkeleton({ panel = true }: { panel?: boolean }) {
  return (
    <Loading label="Setting up your bench" className="absolute inset-0 overflow-hidden bg-[linear-gradient(180deg,#a9d9f0_0%,#c4e7f5_38%,#aee0da_58%,#cfdde5_58.2%,#c3d2da_100%)]">
      <svg aria-hidden viewBox="0 0 320 260" className="absolute left-1/2 top-[8%] h-[44%] w-auto -translate-x-1/2 min-[900px]:left-[calc((100vw-384px)/2)] min-[900px]:top-[17%] min-[900px]:h-[66%] animate-pulse" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M70 240H150M86 240V20M86 78H190" opacity=".8" /><path d="M190 30V96a14 14 0 0 0 28 0V30M182 30H226" fill="#fff" fillOpacity=".35" />
        <path d="M184 240h40M204 240v-60M196 180h16" opacity=".8" />
      </svg>
      {panel && (
        <div className="absolute inset-x-0 bottom-0 rounded-t-[22px] bg-white shadow-card p-4 space-y-3 min-[900px]:inset-x-auto min-[900px]:right-3 min-[900px]:bottom-3 min-[900px]:w-[360px] min-[900px]:rounded-card">
          <div className="flex gap-1">{times(6).map(i => <Bone key={i} className="h-1.5 flex-1 !rounded-full" />)}</div>
          <Bone className="h-6 w-3/5" /><Bone className="h-4" /><Bone className="h-4 w-4/5" />
          <Bone className="h-14 !rounded-2xl" /><div className="grid grid-cols-2 gap-2"><Bone className="h-14 !rounded-2xl" /><Bone className="h-14 !rounded-2xl" /></div><Bone className="h-12 !rounded-2xl" />
        </div>
      )}
    </Loading>
  );
}
