import { useState } from "react";
import { Button } from "@rnine/ninesync";
import { createShare } from "../../modules/posts/api";
import { getErrorMessage } from "../../modules/common/helpers";

/**
 * Share: asks the API for a share token (counted as a share), then copies the
 * post's address with `?share=<token>` to the clipboard. The button says
 * "Link copied" for a moment, or the error.
 */
const ShareButton = ({ postId, onShared }: { postId: number; onShared?: () => void }) => {
  const [state, setState] = useState<{ label: string } | null>(null);

  const share = async () => {
    try {
      const token = await createShare(postId);
      await navigator.clipboard.writeText(`${window.location.origin}/posts/${postId}?share=${token}`);
      setState({ label: "Link copied" });
      onShared?.();
    } catch (err) {
      setState({ label: getErrorMessage(err) });
    }
    setTimeout(() => setState(null), 2000);
  };

  return (
    <Button variant="ghost" size="sm" onClick={() => void share()} aria-live="polite">
      {state?.label ?? "Share"}
    </Button>
  );
};

export default ShareButton;
