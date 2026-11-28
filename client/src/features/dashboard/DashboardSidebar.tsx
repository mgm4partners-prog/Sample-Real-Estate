import { NavLink } from 'react-router-dom';
import type { User } from '@shared/types';
import { Avatar, Badge, Icon } from '@/components/ui';
import { ROLE_LABELS } from '@/utils/labels';
import { cn } from '@/utils/classNames';
import { navForRole } from './navItems';
import type { DashboardCounts } from './DashboardContext';

export interface DashboardSidebarProps {
  user: User;
  counts: DashboardCounts;
  /** Called after a link is followed (closes the mobile drawer). */
  onNavigate?: () => void;
  id?: string;
  open?: boolean;
}

/** Role-aware dashboard navigation with unread badges. */
export function DashboardSidebar({ user, counts, onNavigate, id, open }: DashboardSidebarProps) {
  const sections = navForRole(user.role);
  return (
    <aside id={id} className={cn('dashboard-sidebar', open && 'dashboard-sidebar--open')} aria-label="Dashboard">
      <div className="dashboard-sidebar__profile">
        <Avatar src={user.avatarUrl ?? undefined} name={user.name} size="md" />
        <div className="dashboard-sidebar__who">
          <span className="dashboard-sidebar__name truncate">{user.name}</span>
          <span className="dashboard-sidebar__role">{ROLE_LABELS[user.role]}</span>
        </div>
      </div>
      <nav className="dashboard-sidebar__nav">
        {sections.map((section) => (
          <div key={section.id} className="dashboard-sidebar__section">
            <h2 className="dashboard-sidebar__heading">{section.label}</h2>
            <ul className="dashboard-sidebar__list">
              {section.items.map((item) => {
                const count = item.badge ? counts[item.badge] : 0;
                return (
                  <li key={item.id}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={onNavigate}
                      className={({ isActive }) => cn('dashboard-sidebar__link', isActive && 'dashboard-sidebar__link--active')}
                    >
                      <Icon name={item.icon} size={18} />
                      <span className="dashboard-sidebar__label">{item.label}</span>
                      {count > 0 && (
                        <Badge variant="primary" size="sm" className="dashboard-sidebar__badge">
                          {count > 99 ? '99+' : count}
                          <span className="sr-only"> unread</span>
                        </Badge>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}
