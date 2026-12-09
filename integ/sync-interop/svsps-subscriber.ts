import { exitClosers } from "@ndn/cli-common";
import { digestSigning, Name } from "@ndn/packet";
import { SvSubscriber } from "@ndn/svs";
import { console, fromUtf8 } from "@ndn/util";

import { makeHMAC, openSvSync } from "./svs-common";

const [signer, verifier] = await makeHMAC();
const sync = await openSvSync({ signer, verifier });
const sub = new SvSubscriber({
  sync,
  innerVerifier: digestSigning,
  outerVerifier: verifier,
  mappingVerifier: verifier,
});
sub.addEventListener("error", ({ detail }) => console.error(`SUB-ERR ${detail}`));
exitClosers.push(sub);

sub.subscribe(new Name("/chat")).addEventListener("update", ({ publisher, seqNum, name, payload }) => {
  console.log(`MSG ${publisher}:${seqNum} ${name} ${fromUtf8(payload)}`);
});
