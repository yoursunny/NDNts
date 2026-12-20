import "@ndn/packet/test-fixture/expect";

import { Name } from "@ndn/packet";
import { Decoder, Encoder } from "@ndn/tlv";
import { fromHex } from "@ndn/util";
import { expect, test } from "vitest";

import { StateVector, TT } from "..";

const id1: StateVector.ID = { name: new Name("/one"), boot: 10 };
const id1hex = `${id1.name.valueHex}:${id1.boot}`;
const id2: StateVector.ID = { name: new Name("/two"), boot: 20 };
const id2hex = `${id2.name.valueHex}:${id2.boot}`;
const id4: StateVector.ID = { name: new Name("/four"), boot: 40 };
const id4hex = `${id4.name.valueHex}:${id4.boot}`;
const id5: StateVector.ID = { name: new Name("/five"), boot: 50 };

test("basic", () => {
  const v0 = new StateVector({
    [id1hex]: 1,
    [id2hex]: 2,
  });

  expect(v0.get(id1)).toBe(1);
  const entry2 = v0.getEntry(id2);
  expect(entry2.seqNum).toBe(2);
  expect(entry2.lastUpdate).toBe(0);
  expect(v0.get(id5)).toBe(0);
  expect(v0.getEntry(id5).lastUpdate).toBe(0);

  const wire = fromHex("C922CA0F070508036F6E65D206D4010AD60101CA0F0705080374776FD206D40114D60102");
  expect(Encoder.encode(v0)).toEqualUint8Array(wire);

  const t0 = performance.now();
  v0.set(id4, 44);
  expect(v0.get(id4)).toBe(44);
  expect(v0.getEntry(id4).lastUpdate).toBeGreaterThanOrEqual(t0);

  const v1 = new StateVector();
  v1.set(id2, 2);
  v1.set(id1, 1);

  expect(Encoder.encode(v1)).toEqualUint8Array(wire);

  const v2 = Decoder.decode(wire, StateVector);
  const iterated = Array.from(v2);
  expect(iterated).toHaveLength(2);
  expect(iterated[0]![0].name).toEqualName(id1.name);
  expect(iterated[0]![0].boot).toBe(id1.boot);
  expect(iterated[0]![1]).toBe(1);
  expect(iterated[1]![0].boot).toBe(id2.boot);
  expect(iterated[1]![1]).toBe(2);
});

test("encode-boot", () => {
  const v0 = new StateVector();
  v0.set({ name: new Name("/A"), boot: 1636266330 }, 10);
  v0.set({ name: new Name("/B"), boot: 1636266412 }, 16);
  v0.set({ name: new Name("/C"), boot: 1636266115 }, 25);
  v0.set({ name: new Name("/A"), boot: 1736266473 }, 1);

  const encoder = new Encoder();
  v0.encodeTo(encoder);
  /* eslint-disable max-nested-callbacks */
  expect(encoder).toEncodeAs(({ type, value }) => {
    expect(type).toBe(TT.StateVector);
    expect(value).toMatchTlv(
      ({ type, value }) => {
        expect(type).toBe(TT.StateVectorEntry);
        expect(value).toMatchTlv(
          ({ decoder }) => { expect(decoder.decode(Name)).toEqualName("/A"); },
          ({ type, value }) => {
            expect(type).toBe(TT.SeqNoEntry);
            expect(value).toMatchTlv(
              ({ type, nni }) => {
                expect(type).toBe(TT.BootstrapTime);
                expect(nni).toBe(1636266330);
              },
              ({ type, nni }) => {
                expect(type).toBe(TT.SeqNo);
                expect(nni).toBe(10);
              },
            );
          },
          ({ type, value }) => {
            expect(type).toBe(TT.SeqNoEntry);
            expect(value).toMatchTlv(
              ({ type, nni }) => {
                expect(type).toBe(TT.BootstrapTime);
                expect(nni).toBe(1736266473);
              },
              ({ type, nni }) => {
                expect(type).toBe(TT.SeqNo);
                expect(nni).toBe(1);
              },
            );
          },
        );
      },
      () => undefined,
      () => undefined,
    );
  });
  /* eslint-enable max-nested-callbacks */

  const v1 = Decoder.decode(encoder.output, StateVector);
  expect(v0.toJSON()).toEqual(v1.toJSON());
});

test("compare-merge", () => {
  const v0 = new StateVector({
    [id1hex]: 10,
    [id2hex]: 29,
  });
  const v1 = new StateVector({
    [id1hex]: 12,
    [id2hex]: 22,
    [id4hex]: 40,
  });

  expect(v0.listOlderThan(v0)).toHaveLength(0);
  v0.mergeFrom(v0);
  expect(v0.listOlderThan(v0)).toHaveLength(0);

  expect(v1.listOlderThan(v1)).toHaveLength(0);

  const o01 = v0.listOlderThan(v1);
  expect(o01).toHaveLength(2);
  o01.sort((a, b) => a.id.name.compare(b.id.name));
  expect(o01[0]!.id.name).toEqualName(id1.name);
  expect(o01[0]!.loSeqNum).toBe(11);
  expect(o01[0]!.hiSeqNum).toBe(12);
  expect(o01[1]!.id.name).toEqualName(id4.name);
  expect(o01[1]!.loSeqNum).toBe(1);
  expect(o01[1]!.hiSeqNum).toBe(40);

  const o10 = v1.listOlderThan(v0);
  expect(o10).toHaveLength(1);
  expect(o10[0]!.id.name).toEqualName(id2.name);
  expect(o10[0]!.loSeqNum).toBe(23);
  expect(o10[0]!.hiSeqNum).toBe(29);

  const v0m = new StateVector(v0);
  v0m.mergeFrom(v1);
  expect(v0m.toJSON()).toEqual({
    [id1hex]: 12,
    [id2hex]: 29,
    [id4hex]: 40,
  });

  const v1m = new StateVector(v1);
  v1m.mergeFrom(v0);
  expect(v1m.toJSON()).toEqual({
    [id1hex]: 12,
    [id2hex]: 29,
    [id4hex]: 40,
  });
});
