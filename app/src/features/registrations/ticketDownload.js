import QRCode from "qrcode";
import { formatDateTime } from "../../shared/utils/format";

const WIDTH = 600;
const HEIGHT = 820;
const QR_SIZE = 420;

/**
 * Cuts a text into lines that fit `maxWidth` on the canvas.
 * @param {CanvasRenderingContext2D} context the canvas, with its font set
 * @param {string} text the text
 * @param {number} maxWidth the width of a line in pixels
 * @param {number} [maxLines] keep at most this many lines (the last ends with "…")
 * @returns {string[]} the lines
 */
export const wrapText = (context, text, maxWidth, maxLines = 2) => {
  const lines = [];
  let line = "";
  for (const word of String(text).split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (context.measureText(next).width <= maxWidth || !line) {
      line = next;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1]}…`;
    return kept;
  }
  return lines;
};

/**
 * The file name of a ticket image: "ticket-EVT-X8K2P9T.png".
 * @param {string} code the ticket code
 * @returns {string}
 */
export const ticketFileName = (code) =>
  `ticket-${String(code).replace(/[^A-Za-z0-9-]/g, "")}.png`;

/**
 * Draws the ticket (event title, date, venue, QR code and the code in text)
 * on a canvas and downloads it as a PNG, to show at the door from a phone or
 * to print.
 * @param {{ code: string, title: string, startTime: string, venueName: string,
 *   city?: string }} ticket what the image shows
 * @returns {Promise<void>} resolves once the download started
 */
export const downloadTicketPng = async ({
  code,
  title,
  startTime,
  venueName,
  city,
}) => {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");

  // background and header band
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.fillStyle = "#5b5cf0";
  context.fillRect(0, 0, WIDTH, 110);
  context.fillStyle = "#ffffff";
  context.font = "bold 30px Arial, sans-serif";
  context.fillText("EventFlow ticket", 36, 68);

  // event
  context.fillStyle = "#0c1428";
  context.font = "bold 28px Arial, sans-serif";
  let y = 160;
  for (const line of wrapText(context, title, WIDTH - 72)) {
    context.fillText(line, 36, y);
    y += 36;
  }
  context.fillStyle = "#667085";
  context.font = "20px Arial, sans-serif";
  context.fillText(formatDateTime(startTime), 36, y + 6);
  context.fillText(city ? `${venueName}, ${city}` : venueName, 36, y + 36);

  // QR code, centred
  const qr = new Image();
  qr.src = await QRCode.toDataURL(code, {
    width: QR_SIZE,
    margin: 2,
    errorCorrectionLevel: "M",
  });
  await qr.decode();
  context.drawImage(qr, (WIDTH - QR_SIZE) / 2, y + 66, QR_SIZE, QR_SIZE);

  // the code in text, for typing it when the QR can't be scanned
  context.fillStyle = "#0c1428";
  context.font = "bold 34px 'Courier New', monospace";
  context.textAlign = "center";
  context.fillText(code, WIDTH / 2, y + 66 + QR_SIZE + 48);

  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = ticketFileName(code);
  link.click();
};
