/** Accounts, saved bodies and designs. Shown only when a server offers them. */
import { element } from "./dom.ts";
import type { Layout, Part } from "./viewer.ts";

interface User { name: string; email: string; adult: boolean; designer: boolean }
interface Body { id: string; name: string; link: string }
interface Look extends Body { collection: string; art: { part: Part; design: string }[] }
interface Design extends Layout { id: string; name: string; kind: string; part: Part }
/** How the account reads and sets the body on screen, as link text. */
export interface Tool {
  current: () => string;
  open: (link: string) => void;
  /** Puts an image on a part of the garment, wearing one if need be; `null` takes the image off that part. */
  print: (url: string | null, kind?: string, part?: Part) => Promise<unknown>;
  layout: (layout: Layout, part: Part) => void;
}

const PROVIDERS: Record<string, string> = { google: "Google", microsoft: "Microsoft", apple: "Apple" };

async function api<T = unknown>(path: string, method = "GET", body?: object | FormData): Promise<T> {
  const json = body && !(body instanceof FormData);
  const response = await fetch(`/api${path}`, {
    method,
    headers: json ? { "content-type": "application/json" } : undefined,
    body: json ? JSON.stringify(body) : (body as FormData | undefined),
  });
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? data?.message ?? "That did not work. Try again.");
  return data as T;
}

export async function startAccount(tool: Tool) {
  // A static copy of the site has no server: leave the account button hidden.
  const offered = await api<{ providers: string[] }>("/config").catch(() => null);
  if (!offered?.providers) return;

  const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
  const dialog = $<HTMLDialogElement>("#account");
  const opener = $<HTMLButtonElement>("#open-account");
  const message = $("#account-message");
  const credentials = $<HTMLFormElement>("#credentials");
  const designer = $<HTMLInputElement>("#designer");

  const artwork = $("#artwork");
  const field = (name: string) => $<HTMLInputElement>(`#artwork [name=${name}]`);
  const [size, repeat, moveX, moveY, turn, mirror] = ["artSize", "artRepeat", "artX", "artY", "artTurn", "artMirror"].map(field);
  const partSelect = $<HTMLSelectElement>("#artwork [name=artPart]");
  // Designs on screen, one to a part of the garment; the one being adjusted is `printed`.
  const worn = new Map<Part, Design>();
  let printed: Design | null = null;
  const layoutOf = (): Layout => ({ size: Number(size.value), repeat: repeat.checked, x: Number(moveX.value), y: Number(moveY.value), turn: Number(turn.value), mirror: mirror.checked });
  const PART_NAMES: Record<Part, string> = { all: "whole garment", cups: "cups", band: "band", straps: "straps" };
  const showWorn = () => {
    $("#artwork-worn").replaceChildren(...[...worn].map(([part, design]) => element("li", {}, `${PART_NAMES[part]}: ${design.name} `, button("Adjust", async () => adjust(design)), button("Take off", async () => takeOffPart(part)))));
  };
  const takeOffPart = (part: Part) => {
    worn.delete(part);
    void tool.print(null, undefined, part);
    if (printed && printed.part === part) printed = null;
    printed ??= [...worn.values()][0] ?? null;
    if (printed) adjust(printed);
    else artwork.hidden = true;
    showWorn();
  };
  const takeOff = () => {
    for (const part of [...worn.keys()]) void tool.print(null, undefined, part);
    worn.clear();
    printed = null;
    artwork.hidden = true;
    showWorn();
  };
  const layOut = () => {
    $("#artwork-size").textContent = `${size.value} cm`;
    $("#artwork-x").textContent = `${moveX.value} cm`;
    $("#artwork-y").textContent = `${moveY.value} cm`;
    $("#artwork-turn").textContent = `${turn.value}°`;
    if (printed) tool.layout(layoutOf(), printed.part);
  };
  /** Shows a design's own placement in the controls. */
  const adjust = (design: Design) => {
    printed = design;
    size.value = String(design.size);
    repeat.checked = design.repeat;
    moveX.value = String(design.x);
    moveY.value = String(design.y);
    turn.value = String(design.turn);
    mirror.checked = design.mirror;
    partSelect.value = design.part;
    layOut();
    $("#artwork-name").textContent = design.name;
    artwork.hidden = false;
    const only = design.kind === "other" ? "" : `A ${design.kind} design goes on ${design.kind} styles only. `;
    // Strings and ties are cords, not fabric: only a painted bra has straps to print on.
    $("#artwork-kind").textContent = only + (design.kind === "bra" ? "" : "Straps and strings take no artwork.");
  };

  /** Runs an action and says why if it fails. */
  const attempt = async (action: () => Promise<unknown>) => {
    message.textContent = "";
    try {
      await action();
    } catch (error) {
      message.textContent = (error as Error).message;
    }
  };
  const onSubmit = (selector: string, action: (data: FormData, form: HTMLFormElement) => Promise<unknown>) =>
    $<HTMLFormElement>(selector).addEventListener("submit", (event) => {
      event.preventDefault();
      const form = event.currentTarget as HTMLFormElement;
      void attempt(() => action(new FormData(form), form));
    });
  const button = (text: string, action: () => Promise<unknown>) => {
    const made = element("button", { type: "button", className: "link" }, text);
    made.addEventListener("click", () => void attempt(action));
    return made;
  };

  async function refresh() {
    const session = await api<{ user: User } | null>("/auth/get-session");
    const user = session?.user;
    opener.textContent = user ? "My account" : "Sign in";
    $("#signed-out").hidden = !!user;
    $("#unconfirmed").hidden = !user || user.adult;
    $("#signed-in").hidden = !user?.adult;
    $("#leaving").hidden = !user;
    $("#who").textContent = user ? user.email : "";
    designer.checked = !!user?.designer;
    // Nothing of one person's stays on the page for the next.
    if (!user) for (const list of ["#body-list", "#design-list", "#look-list"]) $(list).replaceChildren();
    if (!user?.designer) takeOff();
    $("#designs").hidden = !user?.designer;
    if (user?.adult) await Promise.all([listBodies(), listLooks(), user.designer ? listDesigns() : null]);
  }

  /** Wears these designs, by part, in place of what is worn. A design since deleted is left out. */
  async function wearArt(art: Look["art"]) {
    takeOff();
    if (!art.length || !designer.checked) return;
    const mine = await api<Design[]>("/designs");
    for (const { part, design } of art) {
      const found = mine.find((d) => d.id === design);
      if (!found) continue;
      const placed = { ...found, part };
      worn.set(part, placed);
      adjust(placed);
      await tool.print(`/api/designs/${found.id}/file`, found.kind, part);
      tool.layout(layoutOf(), part);
    }
    showWorn();
  }

  async function listLooks() {
    const looks = await api<Look[]>("/looks");
    const groups = new Map<string, Look[]>();
    for (const look of looks) groups.set(look.collection, [...(groups.get(look.collection) ?? []), look]);
    $("#collections").replaceChildren(...[...groups.keys()].filter(Boolean).map((name) => element("option", { value: name })));
    $("#look-list").replaceChildren(...(looks.length ? [...groups].sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b))).flatMap(([collection, inside]) => [
      element("h4", {}, collection || "No collection"),
      element("ul", {}, ...inside.map((look) => element("li", {},
        element("span", {}, look.name),
        button("Open", async () => {
          tool.open(look.link);
          await wearArt(look.art);
          dialog.close();
        }),
        button("Rename", async () => {
          const name = prompt("New name", look.name);
          if (name) await api(`/looks/${look.id}`, "PATCH", { name, collection: look.collection });
          await listLooks();
        }),
        button("Collection", async () => {
          const collection = prompt("Collection (empty for none)", look.collection);
          if (collection !== null) await api(`/looks/${look.id}`, "PATCH", { name: look.name, collection });
          await listLooks();
        }),
        button("Delete", async () => {
          if (confirm(`Delete "${look.name}"?`)) await api(`/looks/${look.id}`, "DELETE");
          await listLooks();
        }),
      ))),
    ]) : [element("p", { className: "note" }, "No looks saved yet.")]));
  }

  async function listBodies() {
    const bodies = await api<Body[]>("/bodies");
    $("#body-list").replaceChildren(...(bodies.length ? bodies.map((body) => element("li", {},
      element("span", {}, body.name),
      button("Open", async () => {
        tool.open(body.link);
        dialog.close();
      }),
      button("Rename", async () => {
        const name = prompt("New name", body.name);
        if (name) await api(`/bodies/${body.id}`, "PATCH", { name });
        await listBodies();
      }),
      button("Delete", async () => {
        if (confirm(`Delete "${body.name}"?`)) await api(`/bodies/${body.id}`, "DELETE");
        await listBodies();
      }),
    )) : [element("li", { className: "note" }, "Nothing saved yet.")]));
  }

  async function listDesigns() {
    const designs = await api<Design[]>("/designs");
    $("#design-list").replaceChildren(...(designs.length ? designs.map((design) => element("li", {},
      element("img", { src: `/api/designs/${design.id}/file`, alt: "" }),
      element("span", {}, `${design.name} (${design.kind})`),
      button("Try on", async () => {
        worn.set(design.part, design);
        adjust(design);
        showWorn();
        dialog.close();
        await tool.print(`/api/designs/${design.id}/file`, design.kind, design.part);
        tool.layout(layoutOf(), design.part);
      }),
      button("Delete", async () => {
        if (confirm(`Delete "${design.name}"?`)) {
          await api(`/designs/${design.id}`, "DELETE");
          for (const [part, on] of worn) if (on.id === design.id) takeOffPart(part);
        }
        await listDesigns();
      }),
    )) : [element("li", { className: "note" }, "No designs yet.")]));
  }

  // One form both signs in and creates; the extra fields belong to creating.
  let creating = false;
  const setCreating = (on: boolean) => {
    creating = on;
    for (const field of credentials.querySelectorAll<HTMLElement>(".creating")) {
      field.hidden = !on;
      field.querySelector("input")!.disabled = !on;
    }
    $("#submit-credentials").textContent = on ? "Create account" : "Sign in";
    $("#switch-credentials").textContent = on ? "I have an account" : "Create an account";
  };
  setCreating(false);
  $("#switch-credentials").addEventListener("click", () => setCreating(!creating));
  onSubmit("#credentials", async (data, form) => {
    const { email, password, name } = Object.fromEntries(data);
    await api(creating ? "/auth/sign-up/email" : "/auth/sign-in/email", "POST",
      creating ? { email, password, name, adult: true } : { email, password });
    form.reset();
    setCreating(false);
    await refresh();
  });
  $("#providers").replaceChildren(...offered.providers.map((provider) => button(`Continue with ${PROVIDERS[provider]}`, async () => {
    const { url } = await api<{ url: string }>("/auth/sign-in/social", "POST", { provider, callbackURL: "/", errorCallbackURL: "/" });
    location.assign(url);
  })));
  $("#confirm-adult").addEventListener("click", () => void attempt(async () => {
    await api("/auth/update-user", "POST", { adult: true });
    await refresh();
  }));
  onSubmit("#save-body", async (data, form) => {
    await api("/bodies", "POST", { name: data.get("name"), link: tool.current() });
    form.reset();
    await listBodies();
  });
  onSubmit("#save-look", async (data, form) => {
    const art = [...worn].map(([part, design]) => ({ part, design: design.id }));
    await api("/looks", "POST", { name: data.get("name"), collection: data.get("collection"), link: tool.current(), art });
    form.reset();
    await listLooks();
  });
  designer.addEventListener("change", () => void attempt(async () => {
    await api("/auth/update-user", "POST", { designer: designer.checked });
    await refresh();
  }));
  onSubmit("#upload-design", async (data, form) => {
    await api("/designs", "POST", data);
    form.reset();
    await listDesigns();
  });
  for (const input of [size, repeat, moveX, moveY, turn, mirror]) input.addEventListener("input", layOut);
  const keep = () => void attempt(async () => {
    if (!printed) return;
    Object.assign(printed, layoutOf());
    await api(`/designs/${printed.id}`, "PATCH", { ...layoutOf(), part: printed.part });
  });
  for (const input of [size, repeat, moveX, moveY, turn, mirror]) input.addEventListener("change", keep);
  // A design moved to another part leaves the first, and takes what was there.
  partSelect.addEventListener("change", () => void attempt(async () => {
    const design = printed;
    if (!design) return;
    const to = partSelect.value as Part;
    if (to === design.part) return;
    worn.delete(design.part);
    await tool.print(null, undefined, design.part);
    design.part = to;
    worn.set(to, design);
    showWorn();
    await tool.print(`/api/designs/${design.id}/file`, design.kind, to);
    tool.layout(layoutOf(), to);
    await api(`/designs/${design.id}`, "PATCH", { ...layoutOf(), part: to });
  }));
  $("#remove-artwork").addEventListener("click", takeOff);
  $("#sign-out").addEventListener("click", () => void attempt(async () => {
    await api("/auth/sign-out", "POST", {});
    await refresh();
  }));
  onSubmit("#delete-account", async (data, form) => {
    if (!confirm("Delete your account, saved bodies and designs? This cannot be undone.")) return;
    const password = data.get("password");
    await api("/auth/delete-user", "POST", password ? { password } : {});
    form.reset();
    await refresh();
  });

  opener.addEventListener("click", () => {
    message.textContent = "";
    dialog.showModal();
  });
  $("#close-account").addEventListener("click", () => dialog.close());
  for (const hosted of document.querySelectorAll<HTMLElement>("[data-hosted]")) hosted.hidden = hosted.dataset.hosted !== "yes";
  opener.hidden = false;
  await refresh();
  // A sign-in service that could not finish sends the person back with a reason.
  const failed = new URLSearchParams(location.search).get("error");
  if (failed) {
    message.textContent = failed === "account_not_linked"
      ? "That email already has a password account. Sign in with your password."
      : "That sign-in did not finish. Try again.";
    history.replaceState(null, "", location.pathname + location.hash);
    dialog.showModal();
  }
}
