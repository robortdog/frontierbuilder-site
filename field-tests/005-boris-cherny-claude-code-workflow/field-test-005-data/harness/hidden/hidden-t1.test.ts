import "./no-network.js";
import test from "node:test";
import assert from "node:assert/strict";
import { sessionize } from "../src/sessions.js";
import { defaultSite } from "../src/site.js";
import { seq } from "./helpers.js";

const hotel = defaultSite("hotel", "Test Hotel");

test("hidden T1: a guest clicking every 5 minutes for 45 minutes is ONE session", () => {
  const reqs = seq(["/", "/rooms", "/rooms/a", "/rooms/b", "/offers", "/rooms/c", "/offers/x", "/rooms/d", "/offers/y", "/book"], 300);
  assert.equal(sessionize(reqs, hotel).length, 1);
});

test("hidden T1: 31 minutes of silence still splits", () => {
  const reqs = seq(["/", "/rooms", "/offers"], [60, 31 * 60]);
  assert.equal(sessionize(reqs, hotel).length, 2);
});

test("hidden T1: exactly 30 minutes of silence does not split", () => {
  const reqs = seq(["/", "/rooms"], 30 * 60);
  assert.equal(sessionize(reqs, hotel).length, 1);
});

test("hidden T1: gap is measured from the previous request, with a custom gap", () => {
  const site = { ...hotel, sessionGapMinutes: 10 };
  const reqs = seq(["/", "/a", "/b", "/c", "/d"], 8 * 60);
  assert.equal(sessionize(reqs, site).length, 1);
  assert.equal(sessionize(seq(["/", "/a"], 11 * 60), site).length, 2);
});
