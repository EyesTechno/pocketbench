// The volumes, networks and GPUs of docker run, as Compose writes them.
import { fail } from "./fail.js";

const VOLUME_NAME = /^[a-zA-Z\d][\w.-]+$/;
// The parts between colons. A colon can also be in ${NAME:-value} or after the letter of a disk in Windows.
const PARTS = /(?:^[a-zA-Z]:(?=[\\/])|\$\{[^}]*\}|[^:])+/g;

// "$PWD/data" is "./data": Compose looks in the folder of its file.
const fromHere = (path) => path.replace(/^\$\{PWD\}(?=\/|$)/, ".");

// The parts between commas, as in type=bind,"src=/a,b".
function readList(text) {
  const parts = text.match(/(?:"(?:[^"]|"")*"|[^,"])+/g) ?? [];
  return parts.map((part) => (part.startsWith('"') ? part.slice(1, -1).replaceAll('""', '"') : part));
}

function readPair(text) {
  const equals = text.indexOf("=");
  return equals < 0 ? [text] : [text.slice(0, equals), text.slice(equals + 1)];
}

const isOn = (value) => value === undefined || /^(1|t|true)$/i.test(value);

const unknownPart = (option, name) =>
  fail(
    `"${name}" of --${option} has no equivalent in Compose that this tool knows.`,
    `«${name}» de --${option} no tiene un equivalente en Compose que esta herramienta conozca.`,
  );

// `file` is what goes in the whole compose.yaml.
export function addVolume({ service, file }, text) {
  const [source, ...others] = text.match(PARTS) ?? [];
  service.volumes ??= [];
  service.volumes.push([fromHere(source ?? ""), ...others].join(":"));
  // Without its name, Compose would call it project_name, and what is already in the volume would not be there.
  if (others.length && VOLUME_NAME.test(source)) file.volumes[source] ??= { name: source };
}

const set = (object, group, name, value) => {
  object[group] ??= {};
  object[group][name] = value;
};

const MOUNT_NAMES = { src: "source", dst: "target", destination: "target", ro: "readonly" };

const MOUNT = {
  type: (mount, value) => (mount.type = value),
  source: (mount, value) => (mount.source = fromHere(value)),
  target: (mount, value) => (mount.target = value),
  readonly: (mount, value) => (mount.read_only = isOn(value)),
  consistency: (mount, value) => (mount.consistency = value),
  "bind-propagation": (mount, value) => set(mount, "bind", "propagation", value),
  "bind-recursive": (mount, value) => set(mount, "bind", "recursive", value),
  "bind-create-src": (mount, value) => set(mount, "bind", "create_host_path", isOn(value)),
  "volume-nocopy": (mount, value) => set(mount, "volume", "nocopy", isOn(value)),
  "volume-subpath": (mount, value) => set(mount, "volume", "subpath", value),
  "image-subpath": (mount, value) => set(mount, "image", "subpath", value),
  "tmpfs-size": (mount, value) => set(mount, "tmpfs", "size", value),
  // Docker reads it in base 8, and in YAML a number is in base 10.
  "tmpfs-mode": (mount, value) => set(mount, "tmpfs", "mode", parseInt(value, 8)),
};

export function addMount({ service, file }, text) {
  const mount = { type: "volume" };
  const volume = {};
  for (const part of readList(text)) {
    const [shown, value] = readPair(part);
    const name = MOUNT_NAMES[shown] ?? shown;
    if (Object.hasOwn(MOUNT, name)) {
      MOUNT[name](mount, value);
    } else if (name === "volume-driver") {
      volume.driver = value;
    } else if (name === "volume-opt") {
      set(volume, "driver_opts", ...readPair(value));
    } else if (name === "volume-label") {
      const [label, content = ""] = readPair(value);
      set(volume, "labels", label, content);
    } else {
      throw unknownPart("mount", shown);
    }
  }
  if (!mount.target) throw fail("--mount needs a target.", "A --mount le falta el destino (target).");
  // Without bind-create-src, Docker refuses a folder that does not exist, and Compose would make it.
  if (mount.type === "bind") mount.bind = { create_host_path: false, ...mount.bind };
  service.volumes ??= [];
  service.volumes.push(mount);
  if (mount.type !== "volume") return;
  if (mount.source) file.volumes[mount.source] = { name: mount.source, ...file.volumes[mount.source], ...volume };
  else if (Object.keys(volume).length) throw unknownPart("mount", volume.labels ? "volume-label" : "volume-driver");
}

const NETWORK = {
  ip: (network, value) => (network.ipv4_address = value),
  ip6: (network, value) => (network.ipv6_address = value),
  "mac-address": (network, value) => (network.mac_address = value),
  "gw-priority": (network, value) => (network.gw_priority = Number(value)),
  alias: (network, value) => (network.aliases = [...(network.aliases ?? []), value]),
  "link-local-ip": (network, value) => (network.link_local_ips = [...(network.link_local_ips ?? []), value]),
  "driver-opt": (network, value) => set(network, "driver_opts", ...readPair(value)),
};

// A key cannot have variables, so ${NET} is a network called net with that name.
const keyOf = (name) => name.replace(/[^\w.-]+/g, "").toLowerCase() || "network";

export function addNetwork({ service, file }, text) {
  if (/^(host|none|bridge|default|container:.*)$/.test(text)) {
    service.network_mode = text === "default" ? "bridge" : text;
    return;
  }
  const isLong = /(^|,)name=/.test(text);
  const pairs = isLong ? readList(text).map(readPair) : [["name", text]];
  const [, name] = pairs.find(([key]) => key === "name");
  const network = {};
  for (const [key, value] of pairs) {
    if (key === "name") continue;
    if (!Object.hasOwn(NETWORK, key)) throw unknownPart("network", key);
    NETWORK[key](network, value);
  }
  const key = VOLUME_NAME.test(name) ? name : keyOf(name);
  service.networks ??= {};
  service.networks[key] = network;
  // docker run does not make a network either: it has to be there.
  file.networks[key] ??= { ...(key === name ? {} : { name }), external: true };
}

// --ip, --ip6, --network-alias and --link-local-ip are for the first network.
export function addToNetwork({ service }, option, value) {
  const [network] = Object.values(service.networks ?? {});
  if (!network) {
    throw fail(
      `--${option} only works with a network of your own, in --network.`,
      `--${option} solo funciona con una red propia, en --network.`,
    );
  }
  NETWORK[option.replace("network-", "")](network, value);
}

const GPU = {
  count: (gpu, value) => (gpu.count = value === "all" ? "all" : Number(value)),
  device: (gpu, value) => (gpu.device_ids = value.split(",")),
  driver: (gpu, value) => (gpu.driver = value),
  capabilities: (gpu, value) => (gpu.capabilities = value.split(",")),
};

export function readGpus(text) {
  if (text === "all") return text;
  if (/^\d+$/.test(text)) return [{ count: Number(text) }];
  const gpu = {};
  let last;
  for (const part of readList(text)) {
    // At the start, a value without a name is how many, as in all,capabilities=utility.
    const isCount = last === undefined && /^(all|\d+)$/.test(part);
    const [key, value] = isCount ? ["count", part] : readPair(part);
    if (value === undefined || !Object.hasOwn(GPU, key)) throw unknownPart("gpus", last ? `${last},${part}` : part);
    GPU[key](gpu, value);
    last = part;
  }
  return [gpu];
}
