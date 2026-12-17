import { Crown, Gavel, Shield, type LucideIcon } from "lucide-react";
import { Tag, Tooltip } from "@rnine/ninesync";
import type { Role } from "../../modules/auth/api";
import "./RoleBadge.scss";

/** Each role above USER: its icon and the name its tooltip shows. USER gets no badge. */
const BADGES: Partial<Record<Role, { Icon: LucideIcon; name: string }>> = {
  MODERATOR: { Icon: Gavel, name: "Moderator" },
  ADMIN: { Icon: Shield, name: "Admin" },
  ROOT: { Icon: Crown, name: "Root" },
};

/**
 * A role as an icon-only Tag, with the role's name in a Tooltip on hover.
 * The Tag is a <span>, so it can't take keyboard focus, and Tooltip opens on
 * focus or hover: keyboard users don't get the tooltip.
 */
const RoleBadge = ({ role }: { role: Role }) => {
  const badge = BADGES[role];
  if (!badge) return null;
  const { Icon, name } = badge;
  return (
    <Tooltip content={name}>
      <Tag className="ump-role-badge">
        <Icon size={14} aria-hidden="true" />
      </Tag>
    </Tooltip>
  );
};

export default RoleBadge;
