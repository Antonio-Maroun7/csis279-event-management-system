import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Turns a getUserMedia error into a sentence for the user.
 * @param {Error} error what getUserMedia threw
 * @returns {string} the message to show
 */
const toCameraMessage = (error) => {
  if (error?.name === "NotAllowedError" || error?.name === "SecurityError") {
    return "Camera access was refused: allow it in the browser's address bar";
  }
  if (
    error?.name === "NotFoundError" ||
    error?.name === "OverconstrainedError"
  ) {
    return "No camera found";
  }
  return "The camera could not start";
};

/**
 * The device camera in a <video>: start, stop, switch front / back, and take
 * a photo of the current frame.
 *
 *   const camera = useCamera();
 *   const { start } = camera;
 *   useEffect(() => { start(); }, [start]); // restarts after switchCamera()
 *   <video ref={camera.videoRef} autoPlay playsInline muted />
 *   const photo = camera.capture(); // "data:image/jpeg;base64,..."
 *
 * Every track is stopped when the component unmounts (leaving the page), so
 * the camera light goes off. getUserMedia needs https or localhost.
 *
 * @param {{ facingMode?: "user"|"environment" }} [options] the camera to start
 *   with: "user" (front, default) or "environment" (back, a phone at the door)
 * @returns {{ videoRef: React.RefObject<HTMLVideoElement>, ready: boolean,
 *   error: string, facingMode: string, start: () => Promise<void>,
 *   stop: () => void, capture: () => string|null, switchCamera: () => void }}
 */
const useCamera = ({ facingMode: initialFacingMode = "user" } = {}) => {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  // a start() that finishes after stop() / unmount must not keep the camera on
  const generationRef = useRef(0);
  const [facingMode, setFacingMode] = useState(initialFacingMode);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  /** Stops every track: the camera light goes off. */
  const stop = useCallback(() => {
    generationRef.current += 1;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setReady(false);
  }, []);

  /**
   * Asks for the camera and shows it in the video element.
   * @returns {Promise<void>} resolves when the camera runs or has failed
   */
  const start = useCallback(async () => {
    stop();
    const generation = generationRef.current;
    setError("");

    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        "This browser cannot use the camera (it needs https or localhost)",
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      if (generation !== generationRef.current) {
        // stopped (or restarted) while the browser was asking
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setReady(true);
    } catch (err) {
      if (generation === generationRef.current) {
        setError(toCameraMessage(err));
      }
    }
  }, [facingMode, stop]);

  /**
   * Takes a photo of the current frame.
   * @returns {string|null} a JPEG data URL, or null when the camera is not running
   */
  const capture = useCallback(() => {
    const video = videoRef.current;
    if (!video || !streamRef.current || !video.videoWidth) {
      return null;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.9);
  }, []);

  /**
   * Front ↔ back camera. `start` changes with the facing mode, so a page that
   * starts the camera in an effect depending on `start` restarts it by itself.
   */
  const switchCamera = useCallback(() => {
    setFacingMode((mode) => (mode === "user" ? "environment" : "user"));
  }, []);

  // leaving the page always turns the camera off
  useEffect(() => stop, [stop]);

  return {
    /** the ref to give to the video element */
    videoRef,
    /** true once the camera shows a picture */
    ready,
    /** why the camera could not start ("" when fine) */
    error,
    /** "user" (front) or "environment" (back) */
    facingMode,
    /** asks for the camera and shows it in the video */
    start,
    /** stops every track: the camera light goes off */
    stop,
    /** the current frame as a JPEG data URL, or null */
    capture,
    /** front or back camera */
    switchCamera,
  };
};

export default useCamera;
