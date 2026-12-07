import { useState } from "react";
import { useDispatch } from "react-redux";
import Button from "../../../shared/components/ui/Button";
import QrCode from "../../../shared/components/ui/QrCode";
import { toastAdded } from "../../../shared/store/toastsSlice";
import { downloadTicketPng } from "../ticketDownload";

/**
 * The QR code of a ticket (scanned at the door) and "Download ticket" (a PNG
 * with the event, the date, the venue, the QR code and the code).
 * @param {Object} props
 * @param {string} props.code the ticket code, e.g. "EVT-X8K2P9T"
 * @param {{ title: string, startTime: string, venue?: { name: string, city?: string } }} props.event
 *   the event of the ticket
 * @param {number} [props.size] the size of the QR code in pixels (default 160)
 * @returns {JSX.Element}
 */
const TicketQr = ({ code, event, size = 160 }) => {
  const dispatch = useDispatch();
  const [downloading, setDownloading] = useState(false);

  /** Builds the PNG and starts the download; a failure only shows a toast. */
  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadTicketPng({
        code,
        title: event.title,
        startTime: event.startTime,
        venueName: event.venue?.name ?? "",
        city: event.venue?.city,
      });
    } catch {
      dispatch(toastAdded("The ticket could not be downloaded.", "danger"));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="ticket-qr">
      <QrCode
        value={code}
        size={size}
        alt={`QR code of ticket ${code}: show it at the door`}
      />
      <Button
        variant="secondary"
        size="sm"
        loading={downloading}
        onClick={handleDownload}
      >
        Download ticket
      </Button>
    </div>
  );
};

export default TicketQr;
