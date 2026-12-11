interface StatCardProps {
  title: string;
  value: string;
  subtitle?: string;
}

export function StatCard({ title, value, subtitle }: StatCardProps) {
  return (
    <div className="stat-card animate-fade-in space-y-1.5">
      <p className="text-[13px] text-muted-foreground">{title}</p>
      <p className="text-2xl font-semibold tabular-nums tracking-[-0.02em] text-foreground">{value}</p>
      {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
    </div>
  );
}
