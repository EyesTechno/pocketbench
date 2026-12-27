// What each option of docker run is in a service of Compose: https://docs.docker.com/reference/compose-file/services/
import { fail } from "./fail.js";
import { addMount, addNetwork, addToNetwork, addVolume, readGpus } from "./docker-storage.js";

// A number is written without quotes, and a variable or "1.50" stays as text.
const toNumber = (text) => (String(Number(text)) === text ? Number(text) : text);

const refuse = (option, value, example) =>
  fail(`--${option} does not take "${value}": it is ${example}.`, `--${option} no admite «${value}»: es ${example}.`);

const text =
  (key) =>
  ({ service }, value) =>
    (service[key] = value);

const number =
  (key) =>
  ({ service }, value) =>
    (service[key] = toNumber(value));

const list =
  (key) =>
  ({ service }, value) => {
    service[key] ??= [];
    if (!service[key].includes(value)) service[key].push(value);
  };

// An option inside a group, such as healthcheck.
const inside =
  (group, key, read = (value) => value) =>
  ({ service }, value) =>
    (service[group] = { ...service[group], [key]: read(value) });

// name=value in a map. Without a value it is `empty`: for a variable, Compose takes it from the shell, as Docker does.
const map =
  (key, empty = "") =>
  ({ service }, value) => {
    const [, name, content] = /^([^=]*)(?:=([^]*))?$/.exec(value);
    service[key] ??= {};
    service[key][name] = content ?? empty;
  };

const limit =
  (key, name, read) =>
  ({ service }, value, option) => {
    const [, path, amount] = /^(.+):([^:]+)$/.exec(value) ?? [];
    if (!path) throw refuse(option, value, "/dev/sda:1mb");
    const group = (service.blkio_config ??= {});
    group[key] = [...(group[key] ?? []), { path, [name]: read(amount) }];
  };

function addUlimit({ service }, value, option) {
  const [, name, soft, hard] = /^([a-z]+)=(-?\d+)(?::(-?\d+))?$/.exec(value) ?? [];
  if (!name) throw refuse(option, value, "nofile=1024:2048");
  service.ulimits ??= {};
  service.ulimits[name] = hard === undefined ? Number(soft) : { soft: Number(soft), hard: Number(hard) };
}

// host:address and host=address are the same.
const addHost = (target, value) => list("extra_hosts")(target, value.replace(/^([^:=]+):/, "$1="));

const addVolumesFrom = (target, value) => list("volumes_from")(target, `container:${value}`);

// Compose changes the quotes and the $ of this file, and Docker does not. With this format (Compose 2.30) neither does.
function addEnvFile({ service }, path) {
  service.env_file = [...(service.env_file ?? []), { path, format: "raw" }];
}

export const SERVICE = {
  "add-host": addHost,
  annotation: map("annotations"),
  "blkio-weight": inside("blkio_config", "weight", Number),
  "blkio-weight-device": limit("weight_device", "weight", Number),
  "cap-add": list("cap_add"),
  "cap-drop": list("cap_drop"),
  "cgroup-parent": text("cgroup_parent"),
  cgroupns: text("cgroup"),
  "cpu-count": number("cpu_count"),
  "cpu-percent": number("cpu_percent"),
  "cpu-period": number("cpu_period"),
  "cpu-quota": number("cpu_quota"),
  "cpu-rt-period": number("cpu_rt_period"),
  "cpu-rt-runtime": number("cpu_rt_runtime"),
  "cpu-shares": number("cpu_shares"),
  cpus: number("cpus"),
  "cpuset-cpus": text("cpuset"),
  device: list("devices"),
  "device-cgroup-rule": list("device_cgroup_rules"),
  "device-read-bps": limit("device_read_bps", "rate", String),
  "device-read-iops": limit("device_read_iops", "rate", toNumber),
  "device-write-bps": limit("device_write_bps", "rate", String),
  "device-write-iops": limit("device_write_iops", "rate", toNumber),
  dns: list("dns"),
  "dns-option": list("dns_opt"),
  "dns-search": list("dns_search"),
  domainname: text("domainname"),
  // Without a value, it removes the one of the image.
  entrypoint: ({ service }, value) => (service.entrypoint = value ? [value] : []),
  env: map("environment", null),
  "env-file": addEnvFile,
  expose: list("expose"),
  gpus: ({ service }, value) => (service.gpus = readGpus(value)),
  "group-add": list("group_add"),
  "health-cmd": inside("healthcheck", "test"),
  "health-interval": inside("healthcheck", "interval"),
  "health-retries": inside("healthcheck", "retries", Number),
  "health-start-interval": inside("healthcheck", "start_interval"),
  "health-start-period": inside("healthcheck", "start_period"),
  "health-timeout": inside("healthcheck", "timeout"),
  hostname: text("hostname"),
  init: text("init"),
  interactive: text("stdin_open"),
  ip: (target, value) => addToNetwork(target, "ip", value),
  ip6: (target, value) => addToNetwork(target, "ip6", value),
  ipc: text("ipc"),
  isolation: text("isolation"),
  label: map("labels"),
  "label-file": list("label_file"),
  link: list("external_links"),
  "link-local-ip": (target, value) => addToNetwork(target, "link-local-ip", value),
  "log-driver": inside("logging", "driver"),
  "log-opt": ({ service }, value) => {
    const logging = (service.logging ??= {});
    map("options")({ service: logging }, value);
  },
  "mac-address": text("mac_address"),
  memory: text("mem_limit"),
  "memory-reservation": text("mem_reservation"),
  "memory-swap": text("memswap_limit"),
  "memory-swappiness": number("mem_swappiness"),
  mount: addMount,
  name: text("container_name"),
  network: addNetwork,
  "network-alias": (target, value) => addToNetwork(target, "network-alias", value),
  "no-healthcheck": inside("healthcheck", "disable"),
  "oom-kill-disable": text("oom_kill_disable"),
  "oom-score-adj": number("oom_score_adj"),
  pid: text("pid"),
  "pids-limit": number("pids_limit"),
  platform: text("platform"),
  privileged: text("privileged"),
  publish: list("ports"),
  pull: text("pull_policy"),
  "read-only": text("read_only"),
  restart: text("restart"),
  runtime: text("runtime"),
  "security-opt": list("security_opt"),
  "shm-size": text("shm_size"),
  "stop-signal": text("stop_signal"),
  "stop-timeout": ({ service }, value) => (service.stop_grace_period = `${value}s`),
  "storage-opt": map("storage_opt"),
  sysctl: map("sysctls"),
  tmpfs: list("tmpfs"),
  tty: text("tty"),
  ulimit: addUlimit,
  umask: text("umask"),
  "use-api-socket": text("use_api_socket"),
  user: text("user"),
  userns: text("userns_mode"),
  uts: text("uts"),
  volume: addVolume,
  "volumes-from": addVolumesFrom,
  workdir: text("working_dir"),
};

const NO_EQUIVALENT = [
  "attach",
  "cidfile",
  "cpuset-mems",
  "detach-keys",
  "disable-content-trust",
  "io-maxbandwidth",
  "io-maxiops",
  "publish-all",
  "quiet",
  "sig-proxy",
  "volume-driver",
];

// What someone has to know about an option that is not in the file.
export const NOTES = {
  ...Object.fromEntries(
    NO_EQUIVALENT.map((name) => [
      name,
      { en: `Compose has no equivalent of --${name}.`, es: `Compose no tiene equivalente de --${name}.` },
    ]),
  ),
  detach: { en: "-d: start it with docker compose up -d.", es: "-d: arráncalo con docker compose up -d." },
  rm: {
    en: "--rm: docker compose down removes the container, and docker compose run --rm does it when it ends.",
    es: "--rm: docker compose down borra el contenedor, y docker compose run --rm lo hace cuando termina.",
  },
  link: {
    en: "--link is old. In Compose, the services of a file find each other by their name.",
    es: "--link es antiguo. En Compose, los servicios de un archivo se encuentran por su nombre.",
  },
};
