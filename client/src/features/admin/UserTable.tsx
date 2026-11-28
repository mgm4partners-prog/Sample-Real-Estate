import { useState, type ChangeEvent } from 'react';
import type { User, UserRole } from '@shared/types';
import { api, getErrorMessage } from '@/api';
import { Avatar, Badge, EmptyState, IconButton, Input, Pagination, Select, Skeleton } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useAsync, useDebounce } from '@/hooks';
import { ConfirmDialog } from '@/features/dashboard';
import { formatDate } from '@/utils/format';
import { ROLE_LABELS } from '@/utils/labels';

const ROLE_OPTIONS = (Object.keys(ROLE_LABELS) as UserRole[]).map((value) => ({ value, label: ROLE_LABELS[value] }));
const PAGE_SIZE = 20;

type PendingAction =
  | { kind: 'role'; user: User; role: UserRole }
  | { kind: 'delete'; user: User };

/** Paginated, searchable user directory with role editing and deletion (admin only). */
export function UserTable() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [role, setRole] = useState<UserRole | ''>('');
  const [query, setQuery] = useState('');
  const q = useDebounce(query, 300);
  const [pending, setPending] = useState<PendingAction | null>(null);

  const { data, loading, error, reload, setData } = useAsync(
    (signal) => api.users.list({ page, pageSize: PAGE_SIZE, role: role || undefined, q: q || undefined }, signal),
    [page, role, q],
  );

  const applyRole = async (user: User, next: UserRole) => {
    try {
      const updated = await api.users.update(user.id, { role: next });
      setData((d) => (d ? { ...d, items: d.items.map((u) => (u.id === updated.id ? updated : u)) } : d));
      toast.success(`${user.name} is now ${ROLE_LABELS[next].toLowerCase()}`);
      setPending(null);
    } catch (e) {
      toast.error(getErrorMessage(e, 'Could not update role'));
    }
  };

  const remove = async (user: User) => {
    try {
      await api.users.remove(user.id);
      toast.success(`Deleted ${user.name}`);
      setPending(null);
      if (data && data.items.length === 1 && page > 1) setPage(page - 1);
      else void reload();
    } catch (e) {
      toast.error(getErrorMessage(e, 'Could not delete user'));
    }
  };

  return (
    <div className="admin-users">
      <div className="toolbar">
        <Input
          label="Search users"
          leftIcon="search"
          placeholder="Name or email"
          value={query}
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            setQuery(e.target.value);
            setPage(1);
          }}
          className="toolbar__search"
        />
        <Select
          label="Role"
          value={role}
          placeholder="All roles"
          options={[{ value: '', label: 'All roles' }, ...ROLE_OPTIONS]}
          onChange={(e: ChangeEvent<HTMLSelectElement>) => {
            setRole(e.target.value as UserRole | '');
            setPage(1);
          }}
        />
        {data && <span className="toolbar__count text-sm text-muted">{data.total.toLocaleString()} users</span>}
      </div>

      {error ? (
        <EmptyState icon="alert" title="Could not load users" description={error.message} />
      ) : (
        <div className="table-wrap">
          <table className="table admin-users__table">
            <thead>
              <tr>
                <th scope="col">User</th>
                <th scope="col">Role</th>
                <th scope="col" className="hide-mobile">Joined</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {loading && !data
                ? Array.from({ length: 6 }, (_, i) => (
                    <tr key={i}>
                      <td colSpan={4}><Skeleton height={36} /></td>
                    </tr>
                  ))
                : data?.items.map((u) => {
                    const isMe = u.id === me?.id;
                    return (
                      <tr key={u.id}>
                        <td>
                          <div className="user-cell">
                            <Avatar src={u.avatarUrl ?? undefined} name={u.name} size="sm" />
                            <div className="user-cell__text">
                              <span className="font-medium">
                                {u.name} {isMe && <Badge size="sm" variant="info">You</Badge>}
                              </span>
                              <span className="text-sm text-muted truncate">{u.email}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <select
                            className="select select--sm"
                            value={u.role}
                            aria-label={`Role for ${u.name}`}
                            disabled={isMe}
                            title={isMe ? 'You cannot change your own role' : undefined}
                            onChange={(e) => setPending({ kind: 'role', user: u, role: e.target.value as UserRole })}
                          >
                            {ROLE_OPTIONS.map((o) => (
                              <option key={o.value} value={o.value}>{o.label}</option>
                            ))}
                          </select>
                        </td>
                        <td className="hide-mobile text-sm text-muted">{formatDate(u.createdAt)}</td>
                        <td className="text-right">
                          <IconButton
                            icon="trash"
                            label={`Delete ${u.name}`}
                            variant="ghost"
                            size="sm"
                            disabled={isMe}
                            onClick={() => setPending({ kind: 'delete', user: u })}
                          />
                        </td>
                      </tr>
                    );
                  })}
              {data && data.items.length === 0 && (
                <tr>
                  <td colSpan={4} className="text-center text-muted">No users match these filters.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />}

      <ConfirmDialog
        open={pending?.kind === 'role'}
        title="Change role?"
        description={
          pending?.kind === 'role'
            ? `${pending.user.name} will change from ${ROLE_LABELS[pending.user.role]} to ${ROLE_LABELS[pending.role]}. Their permissions update on their next request.`
            : undefined
        }
        confirmLabel="Change role"
        onClose={() => setPending(null)}
        onConfirm={() => (pending?.kind === 'role' ? applyRole(pending.user, pending.role) : undefined)}
      />
      <ConfirmDialog
        open={pending?.kind === 'delete'}
        title="Delete user?"
        description={
          pending?.kind === 'delete'
            ? `This permanently deletes ${pending.user.name} (${pending.user.email}) and their favorites, saved searches and messages. This cannot be undone.`
            : undefined
        }
        confirmLabel="Delete user"
        danger
        onClose={() => setPending(null)}
        onConfirm={() => (pending?.kind === 'delete' ? remove(pending.user) : undefined)}
      />
    </div>
  );
}
