import { describe, expect, it } from "vitest";
import {
  countryFromRequest,
  countryFromTimeZone,
  detectClientCountry,
  parseCountryCode,
  SUPPORT_DIRECTORY_URL,
  supportResourceForCountry,
} from "@/lib/support";

describe("country helpline mapping", () => {
  it("returns verified local lines and always includes the directory", () => {
    expect(supportResourceForCountry("AU")).toEqual({
      country: "AU",
      lines: [{ name: "Lifeline", phone: "13 11 14", tel: "131114" }],
      directoryUrl: SUPPORT_DIRECTORY_URL,
      emergency: { phone: "000", tel: "000" },
    });
    expect(supportResourceForCountry("in").lines.map((line) => line.phone)).toEqual(["14416", "1800-599-0019"]);
    expect(supportResourceForCountry("US").lines[0]?.phone).toBe("988");
    expect(supportResourceForCountry("CA").lines[0]?.phone).toBe("988");
    expect(supportResourceForCountry("GB").lines[0]?.phone).toBe("116 123");
    expect(supportResourceForCountry("NZ").lines[0]?.phone).toBe("1737");
    expect(supportResourceForCountry("SG").lines[0]?.phone).toBe("1767");
    expect(supportResourceForCountry("IE").lines[0]?.name).toBe("Samaritans");
    expect(supportResourceForCountry("DE").lines[0]?.phone).toBe("0800 111 0 111");
    expect(supportResourceForCountry("FR").lines[0]?.phone).toBe("3114");
    expect(supportResourceForCountry("ZA").lines[0]?.phone).toBe("0800 567 567");
    expect(supportResourceForCountry("ZZ").lines).toEqual([]);
    expect(supportResourceForCountry(null).directoryUrl).toBe("https://findahelpline.com");
    expect(supportResourceForCountry("AU").directoryUrl).toBe("https://findahelpline.com");
    expect(supportResourceForCountry("IN").emergency?.phone).toBe("112");
    expect(supportResourceForCountry("US").emergency?.phone).toBe("911");
    expect(supportResourceForCountry("GB").emergency?.phone).toBe("999");
    expect(supportResourceForCountry("NZ").emergency?.phone).toBe("111");
    expect(supportResourceForCountry("CA").emergency?.phone).toBe("911");
    expect(supportResourceForCountry("DE").emergency?.phone).toBe("112");
    expect(supportResourceForCountry("FR").emergency?.phone).toBe("112");
    expect(supportResourceForCountry(null).emergency).toBeNull();
    expect(supportResourceForCountry("ZZ").emergency).toBeNull();
  });

  it("reads the Vercel country header and ignores unknown codes", () => {
    expect(countryFromRequest({ headers: { get: (name) => (name === "x-vercel-ip-country" ? "au" : null) } })).toBe("AU");
    expect(parseCountryCode("XX")).toBeNull();
    expect(parseCountryCode("IND")).toBeNull();
  });

  it("infers country from timezone when the header is absent", () => {
    expect(countryFromTimeZone("Asia/Kolkata")).toBe("IN");
    expect(countryFromTimeZone("Australia/Sydney")).toBe("AU");
    expect(countryFromTimeZone("Australia/Melbourne")).toBe("AU");
    expect(countryFromTimeZone("America/New_York")).toBe("US");
    expect(countryFromTimeZone("America/Toronto")).toBe("CA");
    expect(countryFromTimeZone("Europe/London")).toBe("GB");
    expect(countryFromTimeZone("Pacific/Auckland")).toBe("NZ");
    expect(countryFromTimeZone("Asia/Singapore")).toBe("SG");
    expect(countryFromTimeZone("Europe/Dublin")).toBe("IE");
    expect(detectClientCountry("Asia/Kolkata")).toBe("IN");
    expect(countryFromTimeZone("Etc/UTC")).toBeNull();
  });
});
