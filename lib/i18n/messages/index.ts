import type { Locale } from "../config";
import common from "./common";
import marketing from "./marketing";
import legal from "./legal";
import auth from "./auth";
import pricing from "./pricing";
import account from "./account";
import manager from "./manager";
import app from "./app";
import setup from "./setup";
import batch from "./batch";
import editor from "./editor";
import fonts from "./fonts";
import hooks from "./hooks";
import engine from "./engine";

const all = { common, marketing, legal, auth, pricing, account, manager, app, setup, batch, editor, fonts, hooks, engine };

export type Namespace = keyof typeof all;
export type Dictionary = { [N in Namespace]: (typeof all)[N]["en"] };

export function dictionaryFor(locale: Locale): Dictionary {
  const out = {} as Record<Namespace, unknown>;
  for (const ns of Object.keys(all) as Namespace[]) out[ns] = all[ns][locale];
  return out as Dictionary;
}
