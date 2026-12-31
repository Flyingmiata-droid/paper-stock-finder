// Registers this page's operations with the agent runtime. agent-manifest.json loads it.
import { App } from "./js/app.js";
import { ActionShapes } from "./js/action-shapes.js";
import { Records } from "./js/records.js";

class SiteActions {
  static registerActions(actions) {
    actions.register({ ...ActionShapes.TRACE, effect: "read", inputSchema: ActionShapes.INPUT, execute: SiteActions.trace });
    actions.register({
      name: "show_on_page",
      description: "Fill in the certificate form on the page and show the result there, with the printable list. Call it only when the visitor asks to see, show or print it on the page. Returns the same answer as website_trace_company, so do not call both.",
      effect: "write",
      inputSchema: ActionShapes.INPUT,
      execute: SiteActions.show,
    });
    actions.register({ ...ActionShapes.ABOUT, effect: "read", inputSchema: ActionShapes.NOTHING, execute: Records.about });
  }

  static async trace(args) {
    return Records.spoken(await App.page.lookUp(args));
  }

  static async show(args) {
    return Records.spoken(await App.page.trace(args));
  }
}

export const registerActions = SiteActions.registerActions;
