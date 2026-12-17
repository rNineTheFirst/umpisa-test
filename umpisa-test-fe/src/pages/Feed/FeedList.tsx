import { useState } from "react";
import { deletePost, type FeedItem } from "../../modules/posts/api";
import { refreshCard } from "../../modules/posts/helpers";
import { getErrorMessage } from "../../modules/common/helpers";
import { Alert } from "@rnine/ninesync";
import ConfirmModal from "../../components/ConfirmModal/ConfirmModal";
import ReactorsModal from "../../components/Reactions/ReactorsModal";
import InfiniteList, { type ListPage } from "../../components/InfiniteList/InfiniteList";
import FeedCard from "./FeedCard";

/**
 * Posts as feed cards in a virtualized infinite list, with Delete asking
 * first and the reactors list: the feed's tabs and a profile's Posts tab.
 * `load` must keep the same identity (useCallback).
 */
const FeedList = ({
  load,
  emptyTitle,
}: {
  load: (offset: number, asOf?: string) => Promise<ListPage<FeedItem>>;
  emptyTitle: string;
}) => {
  const [deleting, setDeleting] = useState<{ item: FeedItem; remove: () => void } | null>(null);
  const [reactors, setReactors] = useState<{ item: FeedItem; replace: (next: FeedItem) => void } | null>(null);
  const [error, setError] = useState<string>();

  const confirmDelete = async () => {
    const target = deleting;
    setDeleting(null);
    if (!target) return;
    try {
      await deletePost(target.item.id);
      target.remove();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <>
      {error && <Alert tone="danger" title={error} onDismiss={() => setError(undefined)} />}
      <InfiniteList
        load={load}
        getKey={(item) => item.id}
        estimateSize={220}
        emptyTitle={emptyTitle}
        renderItem={(item, { remove, replace }) => (
          <FeedCard
            item={item}
            onDelete={() => setDeleting({ item, remove })}
            onReplace={replace}
            onShowReactors={() => setReactors({ item, replace })}
            onError={setError}
          />
        )}
      />
      <ConfirmModal
        isOpen={deleting !== null}
        title="Delete post?"
        message="Are you sure you want to delete this post?"
        confirmLabel="Delete"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
      <ReactorsModal
        target={reactors ? { kind: "post", id: reactors.item.id } : null}
        onClose={() => setReactors(null)}
        onChanged={() => {
          // A moderator deleted someone's reaction: reload the card's counts.
          if (!reactors) return;
          void refreshCard(reactors.item, reactors.replace).catch((err) => setError(getErrorMessage(err)));
        }}
      />
    </>
  );
};

export default FeedList;
