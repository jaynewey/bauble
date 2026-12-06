import { describe, expect, test } from "bun:test";
import { generatePuzzle, HAND_SIZE, MAX_DISTANCE, MIN_DISTANCE } from "../src/core/generator";
import { areLinked, defaultGraph as g, distancesFrom } from "../src/core/graph";
import {
  applyAction,
  createGame,
  DISCARD_LIMIT,
  DISCARD_OFFER_SIZE,
  MAX_DISCARD_CARDS,
  PLAY_OFFER_SIZE,
  playedRoutes,
  replay,
  routeSteps,
  score,
  type Action,
  type GameState,
} from "../src/core/game";
import { shareText } from "../src/core/share";

const dates = Array.from({ length: 400 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 0, 1 + i));
  return d.toISOString().slice(0, 10);
});

describe("generator", () => {
  test("is deterministic and always satisfies its guarantees", () => {
    for (const date of dates) {
      const p = generatePuzzle(date);
      expect(generatePuzzle(date)).toEqual(p);
      const d = distancesFrom(g, p.start).get(p.target) as number;
      expect(d).toBeGreaterThanOrEqual(MIN_DISTANCE);
      expect(d).toBeLessThanOrEqual(MAX_DISTANCE);
      expect(p.hand.length).toBe(HAND_SIZE);
      expect(new Set(p.hand).size).toBe(HAND_SIZE);
      expect(p.hand).not.toContain(p.start);
      expect(p.hand).not.toContain(p.target);
      expect(p.hand.some((c) => areLinked(g, c, p.start) || areLinked(g, c, p.target))).toBe(true);
    }
  });
});

describe("result route", () => {
  const base = createGame(generatePuzzle("2026-12-01"), g);
  const [a, b, c, d] = g.ids as [string, string, string, string];
  const edge = (x: string, y: string) => ({ a: x, b: y, reason: `${x}-${y}`, move: 0 });
  const edges = [edge(a, b), edge(b, c), edge(a, d), edge(d, c), edge(b, d)];
  const state: GameState = {
    ...base,
    puzzle: { ...base.puzzle, start: a, target: c },
    edges,
  };

  test("finds every shortest route through the player's edges", () => {
    const routes = playedRoutes(g, state)
      .map((p) => p.join())
      .sort();
    expect(routes).toEqual([`${a},${b},${c}`, `${a},${d},${c}`].sort());
  });

  test("orders route edges outwards from START and skips chords", () => {
    const steps = routeSteps(playedRoutes(g, state), edges);
    expect(steps).toHaveLength(4);
    expect(steps.slice(0, 2).every((e) => e.a === a || e.b === a)).toBe(true);
    expect(steps.some((e) => e.a === b && e.b === d)).toBe(false);
  });
});

function playable(state: GameState): string | undefined {
  return state.hand.find((c) => applyAction(state, { type: "play", card: c }, g).ok);
}

describe("game", () => {
  const puzzle = generatePuzzle("2026-12-01");

  test("rejects unconnected plays for free", () => {
    const s = createGame(puzzle, g);
    const bad = s.hand.find((c) => !applyAction(s, { type: "play", card: c }, g).ok);
    if (bad) {
      const r = applyAction(s, { type: "play", card: bad }, g);
      expect(r).toEqual({ ok: false, error: "no-connection" });
    }
  });

  test("play costs one, then an offer must be picked", () => {
    const s = createGame(puzzle, g);
    const card = playable(s) as string;
    const r = applyAction(s, { type: "play", card }, g);
    if (!r.ok) throw new Error("expected ok");
    expect(score(r.state)).toBe(1);
    if (r.state.phase === "offer") {
      expect(r.state.offers.length).toBe(PLAY_OFFER_SIZE);
      expect(applyAction(r.state, { type: "play", card }, g).ok).toBe(false);
      const p = applyAction(r.state, { type: "pick", card: r.state.offers[0] as string }, g);
      if (!p.ok) throw new Error("pick failed");
      expect(p.state.hand.length).toBe(HAND_SIZE);
      expect(p.state.deck.length + p.state.hand.length + p.state.board.length).toBe(g.ids.length);
    }
  });

  test("discard is free for score, removes the card for good, and uses the budget", () => {
    const s = createGame(puzzle, g);
    const card = s.hand[0] as string;
    const r = applyAction(s, { type: "discard", cards: [card] }, g);
    if (!r.ok) throw new Error("expected ok");
    expect(score(r.state)).toBe(0);
    expect(r.state.discardsLeft).toBe(DISCARD_LIMIT - 1);
    expect(r.state.hand).not.toContain(card);
    expect(r.state.offers).not.toContain(card);
    expect(r.state.deck).not.toContain(card);
    if (r.state.phase === "offer") expect(r.state.offers.length).toBe(DISCARD_OFFER_SIZE);
  });

  test("discarding several cards in one action uses one charge and draws once", () => {
    const s = createGame(puzzle, g);
    const cards = s.hand.slice(0, MAX_DISCARD_CARDS);
    const r = applyAction(s, { type: "discard", cards }, g);
    if (!r.ok) throw new Error("expected ok");
    expect(r.state.discardsLeft).toBe(DISCARD_LIMIT - 1);
    for (const c of cards) expect(r.state.hand).not.toContain(c);
    expect(r.state.hand.length).toBe(s.hand.length - cards.length);
    if (r.state.phase === "offer") expect(r.state.offers.length).toBe(DISCARD_OFFER_SIZE);
  });

  test("a discard of N cards asks for N picks from the offers", () => {
    const s = createGame(puzzle, g);
    const r = applyAction(s, { type: "discard", cards: s.hand.slice(0, 3) }, g);
    if (!r.ok || r.state.phase !== "offer") throw new Error("expected an offer");
    expect(r.state.offers.length).toBe(DISCARD_OFFER_SIZE);
    expect(r.state.picksLeft).toBe(3);
    const taken = r.state.offers.slice(0, 2);
    let state = r.state;
    for (const card of taken) {
      const p = applyAction(state, { type: "pick", card }, g);
      if (!p.ok) throw new Error("expected ok");
      state = p.state;
    }
    expect(state.phase).toBe("offer");
    expect(state.picksLeft).toBe(1);
    expect(applyAction(state, { type: "pick", card: taken[0] as string }, g)).toEqual({
      ok: false,
      error: "not-offered",
    });
    const last = applyAction(state, { type: "pick", card: state.offers[0] as string }, g);
    if (!last.ok) throw new Error("expected ok");
    expect(last.state.phase).toBe("play");
    expect(last.state.hand.length).toBe(s.hand.length - 3 + 3);
  });

  test("rejects an empty, oversized, duplicated, or off-hand discard", () => {
    const s = createGame(puzzle, g);
    const [a, b, c, d] = s.hand;
    const bad = (cards: string[]) => applyAction(s, { type: "discard", cards }, g);
    expect(bad([])).toEqual({ ok: false, error: "invalid-discard" });
    expect(bad([a, b, c, d].slice(0, MAX_DISCARD_CARDS + 1) as string[])).toEqual({
      ok: false,
      error: "invalid-discard",
    });
    expect(bad([a as string, a as string])).toEqual({ ok: false, error: "invalid-discard" });
    expect(bad(["not-a-card"])).toEqual({ ok: false, error: "not-in-hand" });
  });

  test("discard is refused once the budget is spent", () => {
    const s = { ...createGame(puzzle, g), discardsLeft: 0 };
    expect(applyAction(s, { type: "discard", cards: [s.hand[0] as string] }, g)).toEqual({
      ok: false,
      error: "no-discards",
    });
  });

  test("lost when nothing is playable and no discards remain", () => {
    const stuck = g.ids.filter(
      (id) =>
        id !== puzzle.start &&
        id !== puzzle.target &&
        !areLinked(g, id, puzzle.start) &&
        !areLinked(g, id, puzzle.target),
    );
    const [h1, h2, offered] = stuck as [string, string, string];
    const rest = g.ids.filter(
      (id) => id !== puzzle.start && id !== puzzle.target && id !== h1 && id !== h2,
    );
    const s: GameState = {
      ...createGame(puzzle, g),
      phase: "offer",
      hand: [h1, h2],
      deck: rest,
      offers: [offered],
      picksLeft: 1,
      discardsLeft: 0,
    };
    const r = applyAction(s, { type: "pick", card: offered }, g);
    if (!r.ok) throw new Error("expected ok");
    expect(r.state.phase).toBe("lost");
  });

  test("lost as soon as no route can be built from board, hand and deck", () => {
    const x = g.ids.find(
      (id) =>
        id !== puzzle.start &&
        id !== puzzle.target &&
        !(areLinked(g, id, puzzle.start) && areLinked(g, id, puzzle.target)),
    ) as string;
    const s: GameState = {
      ...createGame(puzzle, g),
      phase: "offer",
      hand: [],
      deck: [x],
      offers: [x],
      board: [puzzle.start, puzzle.target],
    };
    const r = applyAction(s, { type: "pick", card: x }, g);
    if (!r.ok) throw new Error("expected ok");
    expect(r.state.phase).toBe("lost");
  });

  test("greedy play reaches a win and replays identically", () => {
    let s = createGame(puzzle, g);
    const log: Action[] = [];
    for (let i = 0; i < 300 && s.phase !== "won"; i++) {
      let a: Action;
      if (s.phase === "offer") {
        const linked = s.offers.find((o) => s.board.some((n) => areLinked(g, o, n)));
        a = { type: "pick", card: linked ?? (s.offers[0] as string) };
      } else {
        const card = playable(s);
        a = card ? { type: "play", card } : { type: "discard", cards: [s.hand[0] as string] };
      }
      const r = applyAction(s, a, g);
      if (!r.ok) throw new Error(r.error);
      log.push(a);
      s = r.state;
    }
    expect(s.phase).toBe("won");
    expect(replay(puzzle, log, g)).toEqual(s);
    expect(shareText(g, s)).toMatch(/^Bauble 2026-12-01\n.+ → .+\n\d+ cards\n[🟩🟥]*$/u);
  });
});
