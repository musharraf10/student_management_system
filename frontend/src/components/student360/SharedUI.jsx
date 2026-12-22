export function ReadinessBadge({ tier = 'not_assessed' }) {
  const styles = {
    ready: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    almost_ready: 'bg-blue-50 text-blue-800 border-blue-200',
    developing: 'bg-amber-50 text-amber-800 border-amber-200',
    not_assessed: 'bg-slate-100 text-slate-600 border-slate-200',
  };
  const labels = {
    ready: 'Placement Ready',
    almost_ready: 'Almost Ready',
    developing: 'Developing',
    not_assessed: 'Not Assessed',
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${styles[tier] || styles.not_assessed}`}>
      {labels[tier] || tier}
    </span>
  );
}

export function SupportFlagBadge({ flag = 'none' }) {
  if (!flag || flag === 'none') return null;
  const map = {
    needs_support: { label: 'Needs Support', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
    high_potential: { label: 'High Potential', cls: 'bg-amber-50 text-amber-800 border-amber-300' },
    showing_improvement: { label: 'Improving', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  };
  const cfg = map[flag];
  if (!cfg) return null;
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

export function ProgressBar({ value = 0, color = 'bg-brand-700', height = 'h-2' }) {
  const clamped = Math.min(100, Math.max(0, Number(value) || 0));
  return (
    <div className={`w-full rounded-full bg-slate-100 overflow-hidden ${height}`}>
      <div className={`${color} ${height} rounded-full transition-all duration-300`} style={{ width: `${clamped}%` }} />
    </div>
  );
}

export function RatingDots({ value = 0, max = 5 }) {
  const num = Number(value) || 0;
  return (
    <div className="inline-flex items-center gap-1" title={`${num}/${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <span
          key={i}
          className={`h-2 w-2 rounded-full ${i < Math.round(num) ? 'bg-brand-700' : 'bg-slate-200'}`}
        />
      ))}
      <span className="ml-1 text-[11px] font-mono font-semibold text-slate-700">{num || '—'}</span>
    </div>
  );
}

export function HorizontalBarList({ items = [], valueKey = 'count', labelKey = 'label', maxOverride = null, barClass = 'bg-brand-700', suffix = '' }) {
  if (!items || items.length === 0) {
    return <p className="text-xs text-slate-400 py-4 text-center">No data recorded yet.</p>;
  }
  const max = maxOverride || Math.max(...items.map((i) => Number(i[valueKey]) || 0), 1);
  return (
    <div className="space-y-3">
      {items.map((item, idx) => {
        const val = Number(item[valueKey]) || 0;
        const pct = Math.min(100, Math.max(0, (val / max) * 100));
        return (
          <div key={idx} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 truncate pr-2">{item[labelKey]}</span>
              <span className="font-mono font-semibold text-slate-900 shrink-0">
                {val}{suffix}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div className={`h-2 rounded-full ${barClass} transition-all duration-300`} style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-10 px-6 text-center">
      {Icon && <Icon className="mx-auto h-8 w-8 text-slate-300 mb-2" />}
      <p className="text-sm font-semibold text-slate-700">{title}</p>
      {description && <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
