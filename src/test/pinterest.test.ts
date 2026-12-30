import { describe, expect, it } from "vitest";
import { parseBoardLink, selectNewPins, toImportedPin, type ImportedPin } from "@/lib/pinterest";

const pin = (pinId: string, imageKey: string): ImportedPin => ({
  pinId,
  imageKey,
  title: pinId,
  imageUrl: `https://i.pinimg.com/474x/${imageKey}.jpg`,
  color: null,
  link: null,
  domain: null,
});

describe("board links", () => {
  it.each([
    "https://www.pinterest.com/anna/dream-kitchen/",
    "pinterest.com/anna/dream-kitchen",
    "https://uk.pinterest.com/anna/dream-kitchen/?invite_code=1",
    "https://www.pinterest.co.uk/anna/dream-kitchen/lamps/",
    "Check out this board: https://pinterest.com/anna/dream-kitchen",
  ])("reads the board from %s", (link) => {
    expect(parseBoardLink(link)).toEqual({
      kind: "board",
      username: "anna",
      slug: "dream-kitchen",
    });
  });

  it("recognises short share links", () => {
    expect(parseBoardLink("https://pin.it/4aBcD")).toEqual({
      kind: "short",
      url: "https://pin.it/4aBcD",
    });
  });

  it.each([
    "",
    "https://www.pinterest.com/anna/",
    "https://www.pinterest.com/pin/12345/",
    "https://pinterest.com.evil.example/anna/dream-kitchen/",
    "https://example.com/anna/dream-kitchen/",
  ])("refuses %s", (link) => {
    expect(parseBoardLink(link).kind).toBe("invalid");
  });
});

describe("refreshing a board", () => {
  it("adds only pins that aren't tracked yet", () => {
    const added = selectNewPins(
      [
        { pinId: "1", imageKey: "lamp" },
        { pinId: "2", imageKey: "rug" },
      ],
      [pin("3", "vase"), pin("1", "lamp"), pin("2", "rug")],
    );
    expect(added.map((item) => item.pinId)).toEqual(["3"]);
  });

  it("does not add a tracked pin again when Pinterest changes its id", () => {
    expect(selectNewPins([{ pinId: "1", imageKey: "lamp" }], [pin("e1_x", "lamp")])).toEqual([]);
  });

  it("keeps two pins that share a picture as separate items", () => {
    const added = selectNewPins(
      [{ pinId: "1", imageKey: "lamp" }],
      [pin("1", "lamp"), pin("2", "lamp")],
    );
    expect(added.map((item) => item.pinId)).toEqual(["2"]);
  });
});

describe("reading a pin", () => {
  const images = { "474x": { url: "https://i.pinimg.com/474x/aa/lamp.jpg" } };

  it("skips Pinterest's suggestion modules", () => {
    expect(toImportedPin({ type: "story", id: "1", images })).toBeNull();
  });

  it("drops links that aren't web addresses", () => {
    expect(toImportedPin({ id: "1", images, link: "javascript:alert(1)" })?.link).toBeNull();
  });
});
