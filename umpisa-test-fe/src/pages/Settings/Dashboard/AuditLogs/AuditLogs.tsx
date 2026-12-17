import { useEffect, useState } from "react";
import { Alert, Pagination, Select, Table, TextField } from "@rnine/ninesync";
import { getErrorMessage } from "../../../../modules/common/helpers";
import {
  AUDIT_ACTIONS,
  listAuditLogs,
  type AuditAction,
  type AuditLogItem,
} from "../../../../modules/audit/api";
import type { Page } from "../../../../modules/users/api";

const PAGE_SIZES = [10, 20, 50];
const SEARCH_DELAY_MS = 300;

/**
 * /settings/dashboard/audit-logs (Moderator and up). Newest first, filtered
 * by action and by part of the actor's username. The API decides which
 * entries each role sees.
 */
const AuditLogs = () => {
  const [action, setAction] = useState<AuditAction | "">("");
  const [actor, setActor] = useState("");
  const [actorQuery, setActorQuery] = useState(""); // the actor filter, once typing pauses
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [data, setData] = useState<Page<AuditLogItem>>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = actor.trim();
      if (next === actorQuery) {
        // Nothing new to apply: keep the current page, and end the loading the typing started.
        setLoading(false);
        return;
      }
      setActorQuery(next);
      setPage(1);
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [actor, actorQuery]);

  useEffect(() => {
    let current = true;
    listAuditLogs({ action: action || undefined, actor: actorQuery || undefined, page, pageSize })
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
  }, [action, actorQuery, page, pageSize]);

  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / pageSize));

  return (
    <>
      {error && <Alert tone="danger" title={error} onDismiss={() => setError(undefined)} />}
      <div className="ump-dashboard__filters">
        <Select
          label="Action"
          value={action}
          onChange={(e) => {
            setAction(e.target.value as AuditAction | "");
            setPage(1);
            setLoading(true);
          }}
        >
          <option value="">All actions</option>
          {AUDIT_ACTIONS.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Select>
        <TextField
          label="Actor"
          type="search"
          value={actor}
          onChange={(e) => {
            setActor(e.target.value);
            setLoading(true);
          }}
          placeholder="Username"
        />
      </div>
      <Table
        caption="Audit logs"
        hideCaption
        compact
        data={data?.items ?? []}
        keyExtractor={(item) => item.id}
        loading={loading}
        emptyMessage="No entries"
        columns={[
          { key: "createdAt", header: "When", render: (item) => new Date(item.createdAt).toLocaleString() },
          { key: "actor", header: "Actor", render: (item) => item.actor ?? "—" },
          { key: "actorRole", header: "Role then", render: (item) => item.actorRole ?? "—" },
          { key: "action", header: "Action" },
          { key: "target", header: "Target", render: (item) => item.target ?? "—" },
          {
            key: "details",
            header: "Details",
            render: (item) =>
              item.details ? <pre className="ump-dashboard__details">{JSON.stringify(item.details)}</pre> : "—",
          },
        ]}
      />
      <Pagination
        label="Audit log pages"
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

export default AuditLogs;
