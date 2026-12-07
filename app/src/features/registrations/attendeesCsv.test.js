import { describe, expect, it } from "vitest";
import {
  BOM,
  buildAttendeesCsv,
  csvCell,
  csvFileName,
  formatCsvDate,
  slugify,
} from "./attendeesCsv";

describe("csvCell", () => {
  it("leaves plain text as it is", () => {
    expect(csvCell("Sara")).toBe("Sara");
    expect(csvCell(null)).toBe("");
    expect(csvCell(12)).toBe("12");
  });

  it("quotes a cell with a comma, a quote or a line break; quotes are doubled", () => {
    expect(csvCell("Haddad, Sara")).toBe('"Haddad, Sara"');
    expect(csvCell('Say "hi"')).toBe('"Say ""hi"""');
    expect(csvCell("line 1\nline 2")).toBe('"line 1\nline 2"');
  });

  it("neutralizes formulas (CSV injection): = + - @ get a leading apostrophe", () => {
    expect(csvCell('=HYPERLINK("http://evil")')).toBe(
      '"\'=HYPERLINK(""http://evil"")"',
    );
    expect(csvCell("+961 3 123456")).toBe("'+961 3 123456");
    expect(csvCell("-2")).toBe("'-2");
    expect(csvCell("@cmd")).toBe("'@cmd");
  });
});

describe("buildAttendeesCsv", () => {
  it("BOM + header + one CRLF line per attendee, accents kept", () => {
    const csv = buildAttendeesCsv([
      {
        firstName: "Élie",
        lastName: "Haddad, Jr",
        email: "elie@x.com",
        registeredAt: "2026-12-01T08:05:00Z",
        ticket: { code: "EVT-AAAAAAA", checkedInAt: null },
      },
    ]);
    expect(csv.startsWith(BOM)).toBe(true);
    expect(csv.slice(1).split("\r\n")).toEqual([
      "First name,Last name,Email,Ticket code,Registered at,Checked in at",
      'Élie,"Haddad, Jr",elie@x.com,EVT-AAAAAAA,2026-12-01 08:05,',
      "",
    ]);
  });
});

describe("file name helpers", () => {
  it("slugify keeps letters and digits", () => {
    expect(slugify("Tech Meetup: AI & You!")).toBe("tech-meetup-ai-you");
    expect(slugify("Café Été")).toBe("cafe-ete");
    expect(slugify("!!!")).toBe("event");
  });

  it("csvFileName = attendees-<slug>-<yyyy-mm-dd>.csv", () => {
    expect(csvFileName("Spring Meetup", new Date(2026, 11, 7))).toBe(
      "attendees-spring-meetup-2026-12-07.csv",
    );
  });

  it("formatCsvDate gives a sortable local date, empty for none", () => {
    expect(formatCsvDate("2026-12-01T08:05:00Z")).toBe("2026-12-01 08:05");
    expect(formatCsvDate(null)).toBe("");
  });
});
