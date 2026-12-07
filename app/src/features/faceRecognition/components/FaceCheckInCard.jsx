import Button from "../../../shared/components/ui/Button";
import { formatDate } from "../../../shared/utils/format";

/**
 * Card of the Security settings page: is face check-in on, and a link to
 * /face-check-in to turn it on, replace the photo or delete it.
 * @param {Object} props
 * @param {{ consentedAt: string }|null} props.profile the face profile, null when off
 * @param {boolean} props.loading true while the profile loads
 * @returns {JSX.Element}
 */
const FaceCheckInCard = ({ profile, loading }) => {
  return (
    <section className="card card-pad mt-4 face-card">
      <div className="face-card-text">
        <div className="eyebrow">FACE CHECK-IN</div>
        <h3 className="card-title">
          {loading
            ? "Face check-in"
            : profile
              ? `On since ${formatDate(profile.consentedAt)}`
              : "Off"}
        </h3>
        <p className="subtitle">
          Optional: walk in by showing your face at the door instead of your
          ticket. Only 512 numbers computed from your face are stored, never the
          photo, and you can delete them any time.
        </p>
      </div>
      <Button variant={profile ? "secondary" : "primary"} to="/face-check-in">
        {profile ? "Manage face check-in" : "Set up face check-in"}
      </Button>
    </section>
  );
};

export default FaceCheckInCard;
