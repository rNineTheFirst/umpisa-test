const HOUR = 60 * 60 * 1000;
const RELATIVE_FOR = 12 * HOUR;

/** "just now", "5m ago", "3h ago". */
function relative(ms: number) {
  const minutes = Math.floor(ms / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  return `${Math.floor(ms / HOUR)}h ago`;
}

/**
 * When a post or comment was written: relative under 12 hours ("3h ago"),
 * then the absolute date in the browser's locale. The full date is always in
 * the tooltip. Adds "· edited" when it was changed. Not updated while the page
 * stays open.
 */
const PostDate = ({ createdAt, updatedAt }: { createdAt: string; updatedAt?: string | null }) => {
  const date = new Date(createdAt);
  // eslint-disable-next-line react-hooks/purity -- the age is read once per render on purpose
  const age = Date.now() - date.getTime();
  const full = date.toLocaleString();
  return (
    <span className="ump-post-date">
      <time dateTime={date.toISOString()} title={full}>
        {age < RELATIVE_FOR ? relative(Math.max(0, age)) : full}
      </time>
      {updatedAt && <span title={new Date(updatedAt).toLocaleString()}> · edited</span>}
    </span>
  );
};

export default PostDate;
