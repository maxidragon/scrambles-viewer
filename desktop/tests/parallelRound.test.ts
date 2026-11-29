import { describe, expect, it } from "vitest";
import { buildOrderedSets, findParallelRoundSetIndex } from "@shared/utils/schedule";
import { activity, event, room, wcif } from "./fixtures/wcif";

const at = (hour: number) => `2026-05-01T${String(hour).padStart(2, "0")}:00:00Z`;

function competition(rooms: Parameters<typeof wcif>[1]) {
  const doc = wcif(
    [
      event("333", [{ number: 1, format: "a", sets: 2 }]),
      event("pyram", [{ number: 1, format: "a", sets: 2 }]),
      event("222", [{ number: 1, format: "a", sets: 1 }]),
    ],
    rooms,
  );
  return { doc, sets: buildOrderedSets(doc) };
}

const nameOf = (sets: { name: string }[], index: number | null) => (index === null ? null : sets[index]?.name);

describe("findParallelRoundSetIndex", () => {
  it("returns the first set of the round running at the same time in another room", () => {
    const { doc, sets } = competition([
      room("Red", [activity("333-r1", at(10), { endTime: at(11) })]),
      room("Blue", [activity("pyram-r1", at(10), { endTime: at(11) })]),
      room("Main", [activity("222-r1", at(12), { endTime: at(13) })]),
    ]);
    const second = sets.findIndex((s) => s.name === "3x3x3 Round 1 Set B");

    expect(nameOf(sets, findParallelRoundSetIndex(doc, sets, second))).toBe("Pyraminx Round 1 Set A");
  });

  it("returns null when no other round overlaps; touching times do not count", () => {
    const { doc, sets } = competition([
      room("Main", [
        activity("333-r1", at(10), { endTime: at(11) }),
        activity("pyram-r1", at(11), { endTime: at(12) }),
        activity("222-r1", at(12), { endTime: at(13) }),
      ]),
    ]);

    expect(findParallelRoundSetIndex(doc, sets, 0)).toBeNull();
  });

  it("picks the earliest-starting round when several overlap", () => {
    const { doc, sets } = competition([
      room("Red", [activity("333-r1", at(10), { endTime: at(13) })]),
      room("Blue", [activity("222-r1", at(11), { endTime: at(12) }), activity("pyram-r1", at(12), { endTime: at(13) })]),
    ]);
    const cube = sets.findIndex((s) => s.name === "3x3x3 Round 1 Set A");

    expect(nameOf(sets, findParallelRoundSetIndex(doc, sets, cube))).toBe("2x2x2 Round 1 Set A");
  });

  it("returns null for an index outside the list", () => {
    const { doc, sets } = competition([room("Main", [activity("333-r1", at(10), { endTime: at(11) })])]);

    expect(findParallelRoundSetIndex(doc, sets, sets.length)).toBeNull();
  });
});
