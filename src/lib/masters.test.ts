import { describe, expect, it } from "vitest";
import { displayRelation, isSelfRelation, tidyRelation } from "./masters";

describe("displayRelation", () => {
  it("codes", () => { expect(displayRelation("@father", "id")).toBe("Ayah"); expect(displayRelation("@father", "en")).toBe("Father"); });
  it("legacy labels in either locale, case-insensitive", () => {
    expect(displayRelation("ayah", "en")).toBe("Father");
    expect(displayRelation(" Grandmother ", "id")).toBe("Nenek");
  });
  it("unknown / empty / unknown code", () => {
    expect(displayRelation("Pakdhe Joko", "id")).toBe("Pakdhe Joko");
    expect(displayRelation("@nope", "id")).toBe("@nope");
    expect(displayRelation(undefined, "id")).toBe("");
  });
});

describe("isSelfRelation", () => {
  it.each(["@self", "Saya", " aku ", "Me", "SELF", "Myself", "Diri  sendiri"])("%s", (v) => expect(isSelfRelation(v)).toBe(true));
  it("not", () => { expect(isSelfRelation("Ayah")).toBe(false); expect(isSelfRelation(undefined)).toBe(false); });
});

describe("tidyRelation", () => {
  it("master labels and aliases", () => {
    expect(tidyRelation("Ayah")).toBe("@father");
    expect(tidyRelation("Eyang kakung")).toBe("@grandfather");
    expect(tidyRelation("mbah  putri")).toBe("@grandmother");
    expect(tidyRelation("Tante")).toBe("@aunt");
    expect(tidyRelation("Adik ipar")).toBe("@sibling_in_law");
    expect(tidyRelation("Saya")).toBe("@self");
  });
  it("leaves codes, unknown and empty", () => {
    expect(tidyRelation("@father")).toBeNull();
    expect(tidyRelation("Teman kantor")).toBeNull();
    expect(tidyRelation("")).toBeNull();
  });
});
