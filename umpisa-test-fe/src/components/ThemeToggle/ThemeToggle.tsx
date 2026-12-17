import { MoodToggle } from "@rnine/ninesync";
import "./ThemeToggle.scss";

/**
 * The light/dark theme switch, fixed in the top-right corner on every page:
 * ninesync's MoodToggle as it is (Auto, which follows the system, Light,
 * Dark). It remembers the choice in the browser (localStorage and a cookie),
 * not in the user's account.
 */
const ThemeToggle = () => (
  <div className="ump-theme-toggle">
    <MoodToggle label="Theme" />
  </div>
);

export default ThemeToggle;
