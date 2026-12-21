import { Timestamp, Version } from "@ndn/naming-convention2";
import { Component, type NamingConvention } from "@ndn/packet";

export const TT = {
  StateVector: 0xC9,
  StateVectorEntry: 0xCA,
  SeqNoEntry: 0xD2,
  BootstrapTime: 0xD4,
  SeqNo: 0xD6,
  MappingData: 0xCD,
  MappingEntry: 0xCE,
  MappingSeqNo: 0xCC, // SVS-PS has a different SEQ-NO-TYPE definition than SVS
} as const;

export const MappingKeyword = Component.from("MAPPING");
export const Version0 = Version.create(0);
export const Version3 = Version.create(3);
export const ContentTypeEncap = 6;

/**
 * SVS v3 bootstrap timestamp codec.
 *
 * Normally, TimestampNameComponent is encoded as microseconds since epoch.
 * However, SVS v3 has an unusual encoding that encloses seconds since epoch, evidenced in this example:
 * https://github.com/named-data/StateVectorSync/blob/8f0b1c5332ff7e7c56b8c5edc247e5f42b671b11/PubSubSpec.md?plain=1#L41
 *
 * This convention abuses the microsecond-input Timestamp convention so that the same number comes out.
 * Its input and output should be seconds.
 */
export const BootTimestamp: NamingConvention<number> = Timestamp.us;
