// What is under the name of a tool until its code arrives. If it does not arrive, it says so and offers to try again.
import { $, button, el } from "./dom.js";
import { t } from "./language.js";
import { load } from "./load.js";

const SLOW = 400; // Milliseconds before saying that it is opening.
const PATIENCE = 15000; // Milliseconds before offering to try again.

// `show` gets the tool once it has loaded, unless someone has gone somewhere else.
export function showWhenLoaded(id, header, show) {
  const status = el("p", { className: "hint", role: "status" });

  function fail() {
    const retry = () => {
      status.textContent = "";
      header.querySelector("h1").focus();
      tryToOpen();
    };
    status.replaceChildren(t("notLoaded"), " ", button(t("retry"), retry));
  }
  async function tryToOpen() {
    const slow = setTimeout(() => {
      status.textContent = t("opening");
    }, SLOW);
    const stuck = setTimeout(fail, PATIENCE);
    let ready;
    try {
      ready = await load(id);
    } catch (error) {
      console.error(error);
      return fail();
    } finally {
      clearTimeout(slow);
      clearTimeout(stuck);
    }
    if (!status.isConnected) return;
    status.remove();
    $("view").classList.remove("opening");
    show(ready);
  }

  $("view").classList.add("opening");
  $("aside").replaceChildren();
  header.after(status);
  tryToOpen();
}
