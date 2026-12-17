import { useEffect, useState } from "react";
import { Alert, Button, Pagination, Select, Table, TextField } from "@rnine/ninesync";
import { useAuth } from "../../../../context/auth/useAuth";
import type { Role } from "../../../../modules/auth/api";
import { getErrorMessage } from "../../../../modules/common/helpers";
import { listUsers, updateRole, type Page, type UserListItem } from "../../../../modules/users/api";
import { assignableRoles, canChangeRoleOf } from "../../access";

const PAGE_SIZES = [10, 20, 50];
const SEARCH_DELAY_MS = 300;

/**
 * /settings/dashboard/users (Admin and Root): every user, DELETED included,
 * with a search over username and names, and a role Select plus Save per row.
 * The API enforces the role rules; the UI only offers what they allow.
 */
const UsersAdmin = () => {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState(""); // the search, once typing pauses
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [reload, setReload] = useState(0);
  const [data, setData] = useState<Page<UserListItem>>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [chosen, setChosen] = useState<Record<number, Role>>({}); // role picked per row, not saved yet
  const [saving, setSaving] = useState<number>();

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = search.trim();
      if (next === query) {
        // Nothing new to apply: keep the current page, and end the loading the typing started.
        setLoading(false);
        return;
      }
      setQuery(next);
      setPage(1);
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search, query]);

  useEffect(() => {
    let current = true;
    listUsers({ search: query || undefined, page, pageSize })
      .then((result) => {
        if (!current) return;
        setData(result);
        setError(undefined);
      })
      .catch((err) => current && setError(getErrorMessage(err)))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [query, page, pageSize, reload]);

  if (!user) return null;
  const roles = assignableRoles(user);

  const save = async (target: UserListItem) => {
    const role = chosen[target.id];
    if (!role) return;
    setSaving(target.id);
    setNotice(undefined);
    setError(undefined);
    try {
      await updateRole(target.id, role);
      setNotice(`${target.username} is now ${role}`);
      setChosen((c) => {
        const rest = { ...c };
        delete rest[target.id];
        return rest;
      });
      setLoading(true);
      setReload((n) => n + 1);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(undefined);
    }
  };

  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / pageSize));

  return (
    <>
      {error && <Alert tone="danger" title={error} onDismiss={() => setError(undefined)} />}
      {notice && <Alert tone="success" title={notice} onDismiss={() => setNotice(undefined)} />}
      <div className="ump-dashboard__filters">
        <TextField
          label="Search"
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setLoading(true);
          }}
          placeholder="Username or name"
        />
      </div>
      <Table
        caption="Users"
        hideCaption
        data={data?.items ?? []}
        keyExtractor={(item) => item.id}
        loading={loading}
        emptyMessage="No users found"
        columns={[
          { key: "username", header: "Username" },
          { key: "displayName", header: "Name" },
          { key: "userStatus", header: "Status" },
          {
            key: "role",
            header: "Role",
            render: (item) => {
              if (!canChangeRoleOf(user, item)) return item.role;
              const value = chosen[item.id] ?? item.role;
              return (
                <div className="ump-dashboard__role">
                  <Select
                    label={`Role of ${item.username}`}
                    hideLabel
                    value={value}
                    onChange={(e) => setChosen((c) => ({ ...c, [item.id]: e.target.value as Role }))}
                  >
                    {/* Their current role stays listed even when it isn't one this user can give. */}
                    {[...new Set([item.role, ...roles])].map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </Select>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={value === item.role || saving !== undefined}
                    onClick={() => void save(item)}
                  >
                    {saving === item.id ? "Saving..." : "Save"}
                  </Button>
                </div>
              );
            },
          },
        ]}
      />
      <Pagination
        label="Users pages"
        currentPage={page}
        totalPages={totalPages}
        onPageChange={(next) => {
          setPage(next);
          setLoading(true);
        }}
        totalItems={data?.total}
        itemsPerPage={pageSize}
        showItemsPerPageSelector
        itemsPerPageOptions={PAGE_SIZES}
        onItemsPerPageChange={(size) => {
          setPageSize(size);
          setPage(1);
          setLoading(true);
        }}
      />
    </>
  );
};

export default UsersAdmin;
