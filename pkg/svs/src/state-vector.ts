import { Name, TT as l3TT } from "@ndn/packet";
import { type Decoder, type EncodableTlv, type Encoder, EvDecoder, NNI } from "@ndn/tlv";
import { assert, fromHex, KeyMap } from "@ndn/util";

import { TT } from "./an";

const evdContext = new WeakMap<NodeMap, StateVector.ID>();

const EVD = new EvDecoder<NodeMap>("StateVector", TT.StateVector)
  .add(
    TT.StateVectorEntry,
    new EvDecoder<NodeMap>("StateVectorEntry")
      .add(l3TT.Name, (t, { decoder }) => {
        evdContext.set(t, { name: decoder.decode(Name), boot: -1 });
      }, { required: true })
      .add(
        TT.SeqNoEntry,
        new EvDecoder<NodeMap>("SeqNoEntry")
          .add(TT.BootstrapTime, (t, { nni }) => {
            evdContext.get(t)!.boot = nni;
          }, { required: true })
          .add(TT.SeqNo, (t, { nni }) => {
            t.set(IDImpl.from(evdContext.get(t)!), { seqNum: nni, lastUpdate: 0 });
          }, { required: true }),
        { repeat: true },
      )
      .setIsCritical(EvDecoder.alwaysCritical),
    { repeat: true },
  )
  .setIsCritical(EvDecoder.alwaysCritical);

/** SVS state vector. */
export class StateVector {
  /**
   * Constructor.
   * @param from - Copy from state vector or its JSON value.
   */
  constructor(from?: StateVector | Record<string, number>);

  /** @internal */
  constructor(from: NodeMap);

  constructor(from?: StateVector | Record<string, number> | NodeMap) {
    if (from instanceof NodeMap) {
      this.m = from;
      return;
    }

    this.m = new NodeMap();
    if (from instanceof StateVector) {
      for (const [id, seqNum] of from) {
        this.m.set(id, { seqNum, lastUpdate: 0 });
      }
    } else if (from !== undefined) {
      for (const [idStr, seqNum] of Object.entries(from)) {
        const [nameHex, bootStr] = idStr.split(":");
        this.m.set(
          new IDImpl(new Name(fromHex(nameHex!)), Number.parseInt(bootStr!, 10)),
          { seqNum, lastUpdate: 0 },
        );
      }
    }
  }

  private readonly m: NodeMap;

  /**
   * Get node sequence number.
   * @param id - Name and bootstrapTime.
   *
   * @remarks
   * If the node does not exist, returns zero.
   */
  public get(id: StateVector.ID): number {
    return this.getEntry(id).seqNum;
  }

  /**
   * Get node entry.
   * @param id - Name and bootstrapTime.
   *
   * @remarks
   * If the node does not exist, returns an entry with seqNum=0.
   */
  public getEntry(id: StateVector.ID): StateVector.NodeEntry {
    return this.m.get(id) ?? { seqNum: 0, lastUpdate: 0 };
  }

  /**
   * Set node sequence number or entry.
   * @param id - Name and bootstrapTime.
   * @param entry -
   * If specified as number, it's interpreted as sequence number, and `performance.now()` is used
   * as lastUpdate. Otherwise, it's used as the node entry.
   *
   * @remarks
   * Setting sequence number to zero removes the node.
   */
  public set(id: StateVector.ID, entry: number | StateVector.NodeEntry): void {
    entry = typeof entry === "number" ? { seqNum: entry, lastUpdate: performance.now() } : entry;
    if (entry.seqNum <= 0) {
      this.m.delete(id);
    } else {
      this.m.set(IDImpl.from(id), entry);
    }
  }

  /** Iterate over nodes and their sequence numbers. */
  public *[Symbol.iterator](): IterableIterator<[id: StateVector.ID, seqNum: number]> {
    for (const [id, { seqNum }] of this.m) {
      yield [id, seqNum];
    }
  }

  /** Return maximum bootstrap timestamp. */
  public get maxBoot(): number {
    let max = -1;
    for (const [{ boot }] of this.m) {
      max = Math.max(max, boot);
    }
    return max;
  }

  private *iterOlderThan(other: StateVector): Iterable<StateVector.DiffEntry> {
    for (const [id, otherSeqNum] of other) {
      const thisSeqNum = this.get(id);
      if (thisSeqNum < otherSeqNum) {
        yield {
          id,
          loSeqNum: thisSeqNum + 1,
          hiSeqNum: otherSeqNum,
        };
      }
    }
  }

  /** List nodes with older sequence number in this state vector than other. */
  public listOlderThan(other: StateVector): StateVector.DiffEntry[] {
    return Array.from(this.iterOlderThan(other));
  }

  /** Update this state vector to have newer sequence numbers between this and other. */
  public mergeFrom(other: StateVector, lastUpdate = performance.now()): void {
    for (const { id, hiSeqNum } of this.iterOlderThan(other)) {
      this.set(id, { seqNum: hiSeqNum, lastUpdate });
    }
  }

  /** Serialize as JSON. */
  public toJSON(): Record<string, number> {
    const o: Record<string, number> = {};
    for (const [id, seqNum] of this) {
      o[mapKeyOf(id)] = seqNum;
    }
    return o;
  }

  /** Encode StateVector TLV. */
  public encodeTo(encoder: Encoder): void {
    const list = Array.from(this);
    list.sort(([a], [b]) => -(a.name.compare(b.name) || a.boot - b.boot));
    const sizeBefore = encoder.size;

    let seqNoEntries: EncodableTlv[] = [];
    for (const [i, [{ name, boot }, seqNum]] of list.entries()) {
      seqNoEntries.unshift([
        TT.SeqNoEntry,
        [TT.BootstrapTime, NNI(boot)],
        [TT.SeqNo, NNI(seqNum)],
      ]);

      const prevEntry = list[i + 1];
      if (prevEntry?.[0].name.equals(name)) {
        continue;
      }

      encoder.prependTlv(TT.StateVectorEntry, name, ...seqNoEntries);
      seqNoEntries = [];
    }

    encoder.prependTypeLength(TT.StateVector, encoder.size - sizeBefore);
  }

  /** Decode StateVector TLV. */
  public static decodeFrom(decoder: Decoder): StateVector {
    return new StateVector(EVD.decode(new NodeMap(), decoder));
  }
}

export namespace StateVector {
  /** Node identifier. */
  export interface ID {
    /** Node prefix. */
    name: Name;

    /** Node bootstrap timestamp, seconds since Unix epoch. */
    boot: number;
  }

  /** Per-node entry. */
  export interface NodeEntry {
    /** Current sequence number (positive integer). */
    seqNum: number;

    /** Last update timestamp (from `performance.now()`). */
    lastUpdate: number;
  }

  /** Result of {@link StateVector.listOlderThan}. */
  export interface DiffEntry {
    /** Node ID. */
    id: ID;

    /** Low sequence number (inclusive). */
    loSeqNum: number;

    /** High sequence number (inclusive). */
    hiSeqNum: number;
  }
}

export class IDImpl implements StateVector.ID {
  public static from(id: StateVector.ID): IDImpl {
    if (id instanceof IDImpl) {
      return id;
    }
    return new IDImpl(id.name, id.boot);
  }

  constructor(public readonly name: Name, public readonly boot: number) {
    assert(boot >= 0);
  }

  public toString(): string {
    return `${this.name}:${this.boot}`;
  }
}

function mapKeyOf(id: StateVector.ID): string {
  return `${id.name.valueHex}:${id.boot}`;
}

class NodeMap extends KeyMap<IDImpl, StateVector.NodeEntry, string, StateVector.ID> {
  constructor() {
    super(mapKeyOf);
  }
}
