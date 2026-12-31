// What this site shares with other agent sites. Both are reads of public company records
// that the page shows to anyone, so every site may ask. Nothing about a visitor is here.
import { ActionShapes } from "../js/action-shapes.js";
import { Finder } from "../js/finder.js";
import { Records } from "../js/records.js";

class BridgeActions {
  static finder = new Finder(Records.load);

  static registerActions(actions) {
    const shared = { effect: "read", availability: "bridge", callerOrigins: ["*"] };
    actions.register({ ...ActionShapes.TRACE, ...shared, inputSchema: ActionShapes.INPUT, execute: BridgeActions.trace });
    actions.register({ ...ActionShapes.ABOUT, ...shared, inputSchema: ActionShapes.NOTHING, execute: Records.about });
  }

  static async trace(args) {
    return Records.brief(await Records.answer(BridgeActions.finder, args));
  }
}

export const registerActions = BridgeActions.registerActions;
