import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import codedown from "codedown"; // eslint-disable-line import-x/no-extraneous-dependencies
import { transformSync } from "esbuild";

const tsconfigRaw = fs.readFileSync(path.resolve(import.meta.dirname, "tsconfig-literate.json"), "utf8");

/**
 * Node.js loader resolve hook.
 * @type {import("node:module").ResolveHook}
 */
function resolve(specifier, context, nextResolve) {
  const specifierComps = specifier.split("/");
  if (specifierComps.length === 2 && specifierComps[0] === "@ndn") {
    return {
      shortCircuit: true,
      url: pathToFileURL(path.join(import.meta.dirname, "../pkg", specifierComps[1], "lib/mod_node.js")).toString(),
    };
  }

  try {
    const u = new URL(specifier);
    if (u.protocol === "file:" && u.pathname.endsWith(".md")) {
      return {
        format: "md",
        shortCircuit: true,
        url: u.toString(),
      };
    }
  } catch {}

  /** @type {import("node:module").ResolveFnOutput} */
  let r;
  try {
    r = nextResolve(specifier, context);
  } catch (err_) {
    const throwResolveErr = () => {
      const err = new Error(`${err_} when resolving ${specifier} in ${context.parentURL}`);
      err.cause = err_;
      throw err;
    };

    if (specifier.startsWith(".") && !specifier.endsWith(".ts")) {
      try {
        r = nextResolve(specifier.replace(/(\.js)?$/, ".ts"), context);
      } catch {
        throwResolveErr();
      }
    } else {
      throwResolveErr();
    }
  }

  const u = new URL(r.url);
  return {
    format: u.protocol === "file:" && path.extname(fileURLToPath(u)) === ".ts" ? "ts" : undefined,
    shortCircuit: true,
    url: r.url,
  };
}

/**
 * Node.js loader load hook.
 * @type {import("node:module").LoadHook}
 */
function load(url, context, nextLoad) {
  if (!["md", "ts"].includes(context.format)) {
    return nextLoad(url, context);
  }

  const filePath = fileURLToPath(url);
  let content = fs.readFileSync(filePath, "utf8");
  if (context.format === "md") {
    content = codedown(content, "ts");
  }

  const { code } = transformSync(content, {
    format: "esm",
    loader: "ts",
    sourcefile: filePath,
    tsconfigRaw,
  });

  return {
    format: "module",
    shortCircuit: true,
    source: code,
  };
}

registerHooks({ resolve, load });
