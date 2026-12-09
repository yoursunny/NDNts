import { exitClosers } from "@ndn/cli-common";
import { Timestamp } from "@ndn/naming-convention2";
import { digestSigning, Name } from "@ndn/packet";
import { makeInMemoryDataStore } from "@ndn/repo";
import { SvPublisher } from "@ndn/svs";
import { console, toHex, toUtf8 } from "@ndn/util";

import { args, makeHMAC, openSvSync } from "./svs-common";

const [signer, verifier] = await makeHMAC();
const sync = await openSvSync({ signer, verifier });
const pub = new SvPublisher({
  sync,
  id: args.me,
  store: await makeInMemoryDataStore(),
  innerSigner: digestSigning,
  outerSigner: signer,
  mappingSigner: signer,
});
exitClosers.push(pub);

const nameChat = new Name("/chat");

exitClosers.addTimeout(setInterval(async () => {
  const name = nameChat.append(...args.me.comps, Timestamp.us.create(new Date()));
  const msg = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const seqNum = await pub.publish(name, toUtf8(msg));
  console.log(`PUBLISH ${seqNum} ${name} ${msg}`);
}, 5000));
