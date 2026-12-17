import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  Alert,
  Avatar,
  Button,
  Form,
  FormSubmit,
  SegmentedControl,
  Text,
  TextArea,
  TextField,
} from "@rnine/ninesync";
import { useAuth } from "../../../context/auth/useAuth";
import {
  removeImage,
  updateProfile,
  uploadImage,
  type NameFormat,
  type User,
} from "../../../modules/auth/api";
import { getErrorMessage } from "../../../modules/common/helpers";
import { LIMITS, useTouched, validateOptional, validateRequired } from "../../../modules/common/validation";
import { mediaUrl } from "../../../modules/users/api";
import "./ProfileSettings.scss";

type ImageKind = "avatar" | "cover";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // the plan's limit; the API checks it too
const IMAGE_TYPES = "image/png,image/jpeg,image/webp,image/gif";
const BIO_MAX = LIMITS.bio;

const FORMATS: { value: NameFormat; label: string }[] = [
  { value: "FULL", label: "Full" },
  { value: "DEFAULT", label: "Default" },
  { value: "COMPACT", label: "Compact" },
];

/** The name in a format, as the API builds it (for the preview only). */
function previewName(f: string, m: string, l: string, format: NameFormat) {
  const [first, middle, last] = [f.trim(), m.trim(), l.trim()];
  if (format === "FULL") return [first, middle, last].filter(Boolean).join(" ");
  if (format === "COMPACT") return `${first} ${Array.from(last)[0] ?? ""}.`;
  return `${first} ${last}`;
}

/**
 * /settings/profile: the cover and avatar (click one to pick a new image,
 * which uploads right away; Remove to go back to none), then the names, name
 * format and bio, saved with a Save button.
 */
const ProfileSettings = () => {
  const { user, refreshUser } = useAuth();
  if (!user) return null;
  return <ProfileSettingsForm user={user} refreshUser={refreshUser} />;
};

const ProfileSettingsForm = ({ user, refreshUser }: { user: User; refreshUser: () => Promise<User | null> }) => {
  const [fName, setFName] = useState(user.f_name);
  const [mName, setMName] = useState(user.m_name ?? "");
  const [lName, setLName] = useState(user.l_name);
  const [nameFormat, setNameFormat] = useState<NameFormat>(user.name_format);
  const [bio, setBio] = useState(user.bio ?? "");
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const { show, touch } = useTouched();
  const fNameError = validateRequired("First name", fName, LIMITS.name);
  const mNameError = validateOptional("Middle name", mName, LIMITS.name);
  const lNameError = validateRequired("Last name", lName, LIMITS.name);
  const bioError = validateOptional("Bio", bio, BIO_MAX);

  const [imageError, setImageError] = useState<string>();
  const [imageBusy, setImageBusy] = useState<ImageKind>();
  // Added to the image address and raised after each change, so the browser doesn't show its cached copy.
  const [version, setVersion] = useState(0);
  const avatarInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(undefined);
    setSaved(false);
    setBusy(true);
    try {
      await updateProfile({ fName, mName, lName, bio, nameFormat });
      await refreshUser();
      setSaved(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const changeImage = async (kind: ImageKind, action: () => Promise<void>) => {
    setImageError(undefined);
    setImageBusy(kind);
    try {
      await action();
      await refreshUser();
      setVersion((n) => n + 1);
    } catch (err) {
      setImageError(getErrorMessage(err));
    } finally {
      setImageBusy(undefined);
    }
  };

  const handlePick = (kind: ImageKind) => (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // picking the same file again still fires change
    if (!file) return;
    if (file.size > MAX_IMAGE_BYTES) {
      setImageError("The image must be 10 MB or smaller");
      return;
    }
    void changeImage(kind, () => uploadImage(kind, file));
  };

  const src = (kind: ImageKind) => `${mediaUrl(user.username, kind)}?v=${version}`;
  const displayName = previewName(fName, mName, lName, nameFormat);

  return (
    <div className="ump-profile-settings">
      {imageError && <Alert tone="danger" title={imageError} onDismiss={() => setImageError(undefined)} />}

      <div className="ump-profile-settings__images" aria-busy={imageBusy !== undefined}>
        <button
          type="button"
          className="ump-profile-settings__cover"
          onClick={() => coverInput.current?.click()}
          disabled={imageBusy !== undefined}
          aria-label="Change cover image"
        >
          {user.has_cover ? <img src={src("cover")} alt="" /> : <Text tone="muted">Click to add a cover image</Text>}
        </button>
        <button
          type="button"
          className="ump-profile-settings__avatar"
          onClick={() => avatarInput.current?.click()}
          disabled={imageBusy !== undefined}
          aria-label="Change avatar"
        >
          <Avatar name={displayName || user.username} src={user.has_avatar ? src("avatar") : undefined} size="lg" />
        </button>
        <div className="ump-profile-settings__image-actions">
          {user.has_avatar && (
            <Button variant="ghost" size="sm" onClick={() => void changeImage("avatar", () => removeImage("avatar"))}>
              Remove avatar
            </Button>
          )}
          {user.has_cover && (
            <Button variant="ghost" size="sm" onClick={() => void changeImage("cover", () => removeImage("cover"))}>
              Remove cover
            </Button>
          )}
          {imageBusy && <Text tone="muted">Saving image...</Text>}
        </div>
        <input ref={avatarInput} type="file" accept={IMAGE_TYPES} hidden onChange={handlePick("avatar")} />
        <input ref={coverInput} type="file" accept={IMAGE_TYPES} hidden onChange={handlePick("cover")} />
      </div>

      {saved && <Alert tone="success" title="Profile saved" onDismiss={() => setSaved(false)} />}
      <Form onSubmit={handleSubmit} error={error} busy={busy}>
        <TextField
          label="First name"
          value={fName}
          onChange={(e) => setFName(e.target.value)}
          onBlur={touch("fName")}
          error={show("fName", fNameError)}
          required
          maxLength={LIMITS.name}
        />
        <TextField
          label="Middle name"
          value={mName}
          onChange={(e) => setMName(e.target.value)}
          onBlur={touch("mName")}
          error={show("mName", mNameError)}
          maxLength={LIMITS.name}
        />
        <TextField
          label="Last name"
          value={lName}
          onChange={(e) => setLName(e.target.value)}
          onBlur={touch("lName")}
          error={show("lName", lNameError)}
          required
          maxLength={LIMITS.name}
        />
        <div className="ump-profile-settings__format">
          <SegmentedControl label="Name format" options={FORMATS} value={nameFormat} onChange={setNameFormat} />
          <Text variant="body-sm" tone="muted">
            Shown as: {displayName}
          </Text>
        </div>
        <TextArea
          label="Bio"
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          onBlur={touch("bio")}
          error={show("bio", bioError)}
          maxLength={BIO_MAX}
          hint={`${bio.length}/${BIO_MAX}`}
          rows={3}
        />
        <FormSubmit busyLabel="Saving..." disabled={Boolean(fNameError || mNameError || lNameError || bioError)}>
          Save
        </FormSubmit>
      </Form>
    </div>
  );
};

export default ProfileSettings;
