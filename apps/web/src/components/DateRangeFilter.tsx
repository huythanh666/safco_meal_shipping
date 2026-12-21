'use client';

export type DatePreset =
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'this_month'
  | 'last_month'
  | 'custom';

const PRESETS: Array<{ value: DatePreset; label: string }> = [
  { value: 'today', label: 'Hôm nay' },
  { value: 'yesterday', label: 'Hôm qua' },
  { value: 'last_7_days', label: '7 ngày gần nhất' },
  { value: 'last_30_days', label: '30 ngày gần nhất' },
  { value: 'this_month', label: 'Tháng này' },
  { value: 'last_month', label: 'Tháng trước' },
  { value: 'custom', label: 'Tùy chỉnh từ ngày – đến ngày' },
];

export function DateRangeFilter({
  preset,
  from,
  to,
  onChange,
}: {
  preset: DatePreset;
  from: string;
  to: string;
  onChange: (next: { preset: DatePreset; from: string; to: string }) => void;
}) {
  return (
    <div className="safco-card p-3.5 flex flex-wrap items-center gap-2.5">
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.value}
            type="button"
            onClick={() => onChange({ preset: p.value, from, to })}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
              preset === p.value
                ? 'bg-[#115D3F] text-white'
                : 'bg-[#F5FBF6] border border-[#DCECE0] text-slate-700 hover:bg-[#E6F4EA]'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {preset === 'custom' && (
        <div className="flex flex-wrap items-center gap-2 pl-2 border-l border-slate-200">
          <input
            type="date"
            value={from}
            onChange={(e) => onChange({ preset, from: e.target.value, to })}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
          />
          <span className="text-xs text-slate-500">đến</span>
          <input
            type="date"
            value={to}
            onChange={(e) => onChange({ preset, from, to: e.target.value })}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
          />
        </div>
      )}
    </div>
  );
}
