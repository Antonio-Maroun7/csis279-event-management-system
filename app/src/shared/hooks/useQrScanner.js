import { useEffect, useRef } from "react";
import jsQR from "jsqr";

/** How often a frame is analysed (ms): ~4 per second is plenty at a door. */
const SCAN_EVERY_MS = 250;

/** The same code read again within this time is ignored (ms). */
export const SAME_CODE_PAUSE_MS = 3000;

/**
 * A decoder for the current browser: the native BarcodeDetector (Chrome,
 * Edge, Android) when it reads QR codes, otherwise jsQR on a canvas.
 * @returns {Promise<(video: HTMLVideoElement) => Promise<string|null>>}
 *   a function returning the text of the QR code in the frame, or null
 */
const createDecoder = async () => {
  if ("BarcodeDetector" in window) {
    try {
      const formats = await window.BarcodeDetector.getSupportedFormats();
      if (formats.includes("qr_code")) {
        const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
        return async (video) => {
          const codes = await detector.detect(video);
          return codes[0]?.rawValue ?? null;
        };
      }
    } catch {
      // fall back to jsQR below
    }
  }

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  return async (video) => {
    if (!video.videoWidth) return null;
    // a smaller frame decodes faster and still holds a phone-sized QR code
    const scale = Math.min(1, 640 / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(image.data, image.width, image.height)?.data ?? null;
  };
};

/**
 * Reads QR codes from a running camera (the video element of useCamera).
 *
 *   useQrScanner(camera.videoRef, { active: mode === "qr" && camera.ready,
 *                                   onCode: (text) => checkIn(text) });
 *
 * Each frame is analysed at most every 250 ms, never two at once, and the
 * same code is reported once per 3 seconds (the attendee holds the phone in
 * front of the camera: one check-in, not twelve).
 * @param {React.RefObject<HTMLVideoElement>} videoRef the video showing the camera
 * @param {{ active: boolean, onCode: (text: string) => void }} options
 *   active: scan only while true; onCode: called with each new code
 */
const useQrScanner = (videoRef, { active, onCode }) => {
  // the latest callback, without restarting the loop when it changes
  const onCodeRef = useRef(onCode);
  useEffect(() => {
    onCodeRef.current = onCode;
  }, [onCode]);

  useEffect(() => {
    if (!active) return undefined;
    let stopped = false;
    let timer;
    let last = { text: null, at: 0 };

    /** One scan, then schedules the next one. */
    const loop = async (decode) => {
      if (stopped) return;
      try {
        const video = videoRef.current;
        const text = video ? await decode(video) : null;
        const now = Date.now();
        if (
          text &&
          !stopped &&
          (text !== last.text || now - last.at > SAME_CODE_PAUSE_MS)
        ) {
          last = { text, at: now };
          onCodeRef.current(text);
        }
      } catch {
        // a frame that could not be read: try the next one
      }
      if (!stopped) {
        timer = setTimeout(() => loop(decode), SCAN_EVERY_MS);
      }
    };

    createDecoder().then((decode) => loop(decode));

    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [active, videoRef]);
};

export default useQrScanner;
