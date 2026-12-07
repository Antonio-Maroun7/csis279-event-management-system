import { useEffect, useState } from "react";
import QRCode from "qrcode";

/**
 * A QR code of `value`, generated in the browser (no request).
 *
 *   <QrCode value="EVT-X8K2P9T" size={200} />
 *
 * Error correction "M" and a quiet zone of 2 modules: easy to read from a
 * phone screen at the door.
 * @param {Object} props
 * @param {string} props.value the text to encode (a ticket code)
 * @param {number} [props.size] width and height in pixels (default 180)
 * @param {string} [props.alt] the image description (default "QR code of <value>")
 * @param {string} [props.className] extra CSS classes
 * @returns {JSX.Element}
 */
const QrCode = ({ value, size = 180, alt, className = "" }) => {
  const [src, setSrc] = useState("");

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(value, {
      width: size,
      margin: 2,
      errorCorrectionLevel: "M",
    })
      .then((url) => {
        if (!cancelled) setSrc(url);
      })
      .catch(() => {
        // a value too long for a QR code: the text code is still shown
        if (!cancelled) setSrc("");
      });
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  return (
    <div
      className={`qr-code ${className}`}
      style={{ width: size, height: size }}
    >
      {src && (
        <img
          src={src}
          width={size}
          height={size}
          alt={alt ?? `QR code of ${value}`}
        />
      )}
    </div>
  );
};

export default QrCode;
