import Alert from "./Alert";

/**
 * The live camera of useCamera(), with an oval face guide.
 * The front camera is mirrored, like a mirror (the photo itself is not).
 *
 *   const camera = useCamera();
 *   <CameraView {...camera} label="Camera: put your face in the oval" />
 *
 * @param {Object} props the values returned by useCamera(), plus:
 * @param {React.RefObject<HTMLVideoElement>} props.videoRef the video element of useCamera
 * @param {boolean} props.ready true once the camera shows a picture
 * @param {string} props.error why the camera could not start ("" when fine)
 * @param {"user"|"environment"} props.facingMode front or back camera
 * @param {string} props.label what the camera is for (aria-label of the video)
 * @param {boolean} [props.showGuide] draw the oval face guide (default true)
 * @param {React.ReactNode} [props.children] shown over the video (e.g. a QR frame)
 * @returns {JSX.Element}
 */
const CameraView = ({
  videoRef,
  ready,
  error,
  facingMode,
  label,
  showGuide = true,
  children,
}) => {
  const mirrored = facingMode === "user";

  return (
    <div className="camera">
      <div className="camera-frame">
        <video
          ref={videoRef}
          className={`camera-video ${mirrored ? "is-mirrored" : ""}`}
          autoPlay
          playsInline
          muted
          aria-label={label}
        />
        {showGuide && ready && (
          <div className="camera-guide" aria-hidden="true" />
        )}
        {!ready && !error && (
          <div className="camera-placeholder">Starting the camera...</div>
        )}
        {children}
      </div>
      <Alert variant="warning">{error}</Alert>
    </div>
  );
};

export default CameraView;
