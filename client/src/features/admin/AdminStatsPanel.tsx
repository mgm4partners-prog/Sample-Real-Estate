import type { AdminStats, PropertyType } from '@shared/types';
import { Card, CardBody, CardHeader } from '@/components/ui';
import { BarChart, DonutChart, LineChart } from '@/features/charts';
import { StatCard, percentChange } from '@/features/dashboard';
import { formatNumber, formatPercent } from '@/utils/format';
import { PROPERTY_TYPE_LABELS } from '@/utils/labels';

export interface AdminStatsPanelProps {
  stats: AdminStats;
}

/** Axis label for a "YYYY-MM" month key: "2026-03" -> "Mar". */
export function monthLabel(month: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(month);
  if (!m) return month;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'short' });
}

function monthTitle(month: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(month);
  if (!m) return month;
  return new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

/** Cumulative running total of monthly signups (growth curve). */
export function cumulative(series: Array<{ month: string; count: number }>): Array<{ month: string; total: number }> {
  let running = 0;
  return series.map((s) => {
    running += s.count;
    return { month: s.month, total: running };
  });
}

export function AdminStatsPanel({ stats }: AdminStatsPanelProps) {
  const byType = (Object.keys(stats.listingsByType) as PropertyType[])
    .map((type) => ({ type, count: stats.listingsByType[type] ?? 0 }))
    .sort((a, b) => b.count - a.count);
  const signups = stats.signupsByMonth;
  const last = signups[signups.length - 1]?.count ?? 0;
  const prev = signups[signups.length - 2]?.count ?? 0;
  const activeShare = stats.listings > 0 ? (stats.activeListings / stats.listings) * 100 : 0;
  const growth = cumulative(signups);

  return (
    <div className="admin-stats">
      <div className="stat-grid">
        <StatCard
          label="Users"
          value={formatNumber(stats.users)}
          icon="user"
          tone="primary"
          delta={percentChange(last, prev)}
          hint="signups vs. last month"
          trend={signups.map((s) => s.count)}
        />
        <StatCard label="Agents" value={formatNumber(stats.agents)} icon="building" tone="success"
          hint={`${stats.users > 0 ? formatPercent((stats.agents / stats.users) * 100) : '0%'} of users`} />
        <StatCard label="Listings" value={formatNumber(stats.listings)} icon="home" tone="warning"
          hint={`${formatNumber(stats.activeListings)} active (${formatPercent(activeShare)})`} />
        <StatCard label="Inquiries" value={formatNumber(stats.inquiries)} icon="mail" tone="danger"
          hint={stats.activeListings > 0 ? `${(stats.inquiries / stats.activeListings).toFixed(1)} per active listing` : undefined} />
      </div>

      <div className="dashboard-grid dashboard-grid--2-1">
        <Card>
          <CardHeader>
            <h2 className="card-title">New signups by month</h2>
          </CardHeader>
          <CardBody>
            <BarChart
              data={signups}
              label={(d) => d.month}
              value={(d) => d.count}
              formatAxisLabel={monthLabel}
              valueLabel="Signups"
              showValues
              ariaLabel={`Monthly signups over the last ${signups.length} months`}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader>
            <h2 className="card-title">Listings by type</h2>
          </CardHeader>
          <CardBody>
            <DonutChart
              data={byType}
              label={(d) => PROPERTY_TYPE_LABELS[d.type]}
              value={(d) => d.count}
              centerLabel="Listings"
              ariaLabel="Share of listings by property type"
            />
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <h2 className="card-title">User growth</h2>
        </CardHeader>
        <CardBody>
          <LineChart
            data={growth}
            x={(d) => d.month}
            series={[{ key: 'total', label: 'Users signed up (cumulative)', value: (d) => d.total }]}
            area
            formatAxisLabel={monthLabel}
            formatTooltipTitle={(m) => monthTitle(m)}
            ariaLabel="Cumulative user signups over time"
          />
        </CardBody>
      </Card>
    </div>
  );
}
