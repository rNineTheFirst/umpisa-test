import { Button, Modal, Text } from "@rnine/ninesync";

/** A yes/no question in a ninesync Modal, like the logout one: Cancel (ghost) and the action (primary). */
const ConfirmModal = ({
  isOpen,
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) => (
  <Modal
    isOpen={isOpen}
    onClose={onCancel}
    title={title}
    showCloseButton
    footer={
      <>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </>
    }
  >
    <Text>{message}</Text>
  </Modal>
);

export default ConfirmModal;
