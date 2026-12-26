// Reads the options of docker run: https://docs.docker.com/reference/cli/docker/container/run/
import { fail } from "./fail.js";

const LETTERS = {
  a: "attach",
  c: "cpu-shares",
  d: "detach",
  e: "env",
  h: "hostname",
  i: "interactive",
  l: "label",
  m: "memory",
  p: "publish",
  P: "publish-all",
  q: "quiet",
  t: "tty",
  u: "user",
  v: "volume",
  w: "workdir",
};

// Other names that Docker takes for the same option.
const ALIASES = { net: "network", "net-alias": "network-alias", "dns-opt": "dns-option" };

const words = (text) => new Set(text.trim().split(/\s+/));

const FLAGS = words(`
  detach disable-content-trust help init interactive no-healthcheck oom-kill-disable privileged publish-all quiet
  read-only rm sig-proxy tty use-api-socket
`);

const WITH_VALUE = words(`
  add-host annotation attach blkio-weight blkio-weight-device cap-add cap-drop cgroup-parent cgroupns cidfile
  cpu-count cpu-percent cpu-period cpu-quota cpu-rt-period cpu-rt-runtime cpu-shares cpus cpuset-cpus cpuset-mems
  detach-keys device device-cgroup-rule device-read-bps device-read-iops device-write-bps device-write-iops dns
  dns-option dns-search domainname entrypoint env env-file expose gpus group-add health-cmd health-interval
  health-retries health-start-interval health-start-period health-timeout hostname io-maxbandwidth io-maxiops ip ip6
  ipc isolation label label-file link link-local-ip log-driver log-opt mac-address memory memory-reservation
  memory-swap memory-swappiness mount name network network-alias oom-score-adj pid pids-limit platform publish pull
  restart runtime security-opt shm-size stop-signal stop-timeout storage-opt sysctl tmpfs ulimit umask user userns uts
  volume volume-driver volumes-from workdir
`);

const TRUE = /^(1|t|true)$/i;
const FALSE = /^(0|f|false)$/i;

const unknown = (shown) =>
  fail(`docker run does not have the option ${shown}.`, `docker run no tiene la opción ${shown}.`);

function readFlag(name, value = "true") {
  if (TRUE.test(value)) return [name, true];
  if (FALSE.test(value)) return [name, false];
  throw fail(`--${name} can only be true or false.`, `--${name} solo puede ser true o false.`);
}

export const ALL_OPTIONS = [...FLAGS, ...WITH_VALUE];

// Takes the options from the start of a list of words, and returns them as [name, value]. The first word that is not
// an option is the image, and everything after it is for the container.
export function takeOptions(rest) {
  const options = [];
  const valueOf = (shown) => {
    if (!rest.length) throw fail(`${shown} needs a value.`, `A ${shown} le falta un valor.`);
    return rest.shift();
  };
  const readLong = (word) => {
    const [, shown, given] = /^--([^=]*)(?:=([^]*))?$/.exec(word);
    const name = ALIASES[shown] ?? shown;
    if (FLAGS.has(name)) options.push(readFlag(name, given));
    else if (WITH_VALUE.has(name)) options.push([name, given ?? valueOf(`--${shown}`)]);
    else throw unknown(`--${shown}`);
  };
  // Several letters can go together, as in -itd, and the last one can have its value next to it, as in -p80:80.
  const readLetters = (word) => {
    for (let i = 1; i < word.length; i++) {
      const name = LETTERS[word[i]];
      if (!name) throw unknown(`-${word[i]}`);
      const next = word.slice(i + 1);
      if (WITH_VALUE.has(name)) {
        options.push([name, next ? next.replace(/^=/, "") : valueOf(`-${word[i]}`)]);
        return;
      }
      if (next.startsWith("=")) {
        options.push(readFlag(name, next.slice(1)));
        return;
      }
      options.push([name, true]);
    }
  };
  while (rest[0]?.startsWith("-") && rest[0] !== "-") {
    const word = rest.shift();
    if (word === "--") break;
    if (word.startsWith("--")) readLong(word);
    else readLetters(word);
  }
  return options;
}
