import { exitClosers, openUplinks } from "@ndn/cli-common";
import { createSigner, createVerifier, HMAC } from "@ndn/keychain";
import { Name, type Signer, type Verifier } from "@ndn/packet";
import { SvSync } from "@ndn/svs";
import yargs from "yargs";
import { hideBin } from "yargs/helpers";

export const args = yargs(hideBin(process.argv))
  .positional("me", {
    coerce(arg: string) {
      return new Name(arg);
    },
    default: "/NDNts-svs3",
    type: "string",
  })
  .parseSync();

export const groupPrefix = new Name("/ndn/svs");
export const myDataPrefix = args.me.append(...groupPrefix.comps);

export async function makeHMAC(): Promise<[Signer, Verifier]> {
  const key = await HMAC.cryptoGenerate({
    importRaw: Buffer.from("dGhpcyBpcyBhIHNlY3JldCBtZXNzYWdl", "base64"),
  }, false);
  return [createSigner(HMAC, key), createVerifier(HMAC, key)];
}

export async function openSvSync(hmac: Pick<SvSync.Options, "signer" | "verifier"> = {}): Promise<SvSync> {
  await openUplinks();

  const opts: SvSync.Options = {
    groupPrefix,
    ...hmac,
  };

  const sync = await SvSync.create(opts);
  exitClosers.push(sync);
  return sync;
}
