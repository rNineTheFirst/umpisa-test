import { useEffect, useState } from "react";
import { Alert, Button, Modal, Skeleton, Text } from "@rnine/ninesync";
import { getErrorMessage } from "../../modules/common/helpers";
import {
  REACTIONS,
  deleteReactionOf,
  getReactors,
  type ReactionTarget,
  type Reactor,
} from "../../modules/posts/api";

const emojiOf = (id: string) => REACTIONS.find((r) => r.id === id)?.emoji ?? id;

/**
 * Who reacted to a post or comment, opened from its counts. Rows the viewer
 * may delete (Moderators and up, by role) have a Delete button.
 */
const ReactorsModal = ({
  target,
  onClose,
  onChanged,
}: {
  target: ReactionTarget | null;
  onClose: () => void;
  /** After a reaction is deleted, so the counts can reload. */
  onChanged: () => void;
}) => {
  const [loaded, setLoaded] = useState<{ key: string; rows: Reactor[] }>();
  const [error, setError] = useState<string>();
  const [reload, setReload] = useState(0);
  const key = target ? `${target.kind}-${target.id}-${reload}` : "";

  useEffect(() => {
    if (!target) return;
    let current = true;
    getReactors(target)
      .then((rows) => current && setLoaded({ key, rows }))
      .catch((err) => current && setError(getErrorMessage(err)));
    return () => {
      current = false;
    };
  }, [target, key]);

  const remove = async (row: Reactor) => {
    if (!target) return;
    try {
      await deleteReactionOf(target, row.userId);
      setReload((n) => n + 1);
      onChanged();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const rows = loaded?.key === key ? loaded.rows : undefined;
  return (
    <Modal isOpen={target !== null} onClose={onClose} title="Reactions" showCloseButton>
      {error && <Alert tone="danger" title={error} onDismiss={() => setError(undefined)} />}
      {!rows ? (
        <Skeleton />
      ) : rows.length === 0 ? (
        <Text tone="muted">No reactions</Text>
      ) : (
        <ul className="ump-reactors">
          {rows.map((row) => (
            <li key={row.userId} className="ump-reactors__row">
              <span aria-hidden="true">{emojiOf(row.reaction)}</span>
              <span className="ump-reactors__name">
                {row.displayName} <Text as="span" variant="body-sm" tone="muted">@{row.username}</Text>
              </span>
              {row.canDelete && (
                <Button variant="ghost" size="sm" onClick={() => void remove(row)}>
                  Delete
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
};

export default ReactorsModal;
