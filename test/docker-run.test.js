import test from "node:test";
import assert from "node:assert/strict";
import { dockerRun } from "../tools/index.js";
import { ALL_OPTIONS } from "../tools/docker-options.js";
import { NOTES, SERVICE } from "../tools/docker-service.js";
import { parseYaml } from "../tools/yaml-parse.js";

const convert = (text) => dockerRun.run({ text });
const read = async (text) => parseYaml(await convert(text))[0];
const service = async (options) => {
  const { services } = await read(`docker run ${options} app`);
  const { image, ...rest } = services.app ?? Object.values(services)[0];
  assert.equal(image, "app");
  return rest;
};

test("writes a file that is easy to read", async () => {
  const command = `docker run -d --name web \\
    -p 8080:80 -v ./site:/www:ro -v logs:/logs \\
    -e TZ=Europe/Madrid --restart=unless-stopped nginx:1.29 nginx -g 'daemon off;'`;
  const lines = [
    "# -d: start it with docker compose up -d.",
    "services:",
    "  web:",
    '    image: "nginx:1.29"',
    "    container_name: web",
    "    ports:",
    '      - "8080:80"',
    "    volumes:",
    '      - "./site:/www:ro"',
    '      - "logs:/logs"',
    "    environment:",
    "      TZ: Europe/Madrid",
    "    restart: unless-stopped",
    "    command:",
    "      - nginx",
    '      - "-g"',
    '      - "daemon off;"',
    "volumes:",
    "  logs:",
    "    name: logs",
    "",
  ];
  assert.equal(await convert(command), lines.join("\n"));
});

test("every option of docker run is in the file or explained", () => {
  for (const name of ALL_OPTIONS) {
    if (name !== "help") assert.ok(SERVICE[name] || NOTES[name], name);
  }
});

test("reads options in all the ways that Docker does", async () => {
  assert.deepEqual(await service("-itp80:80 -p=81:81 --tty=false -m 1g"), {
    stdin_open: true,
    tty: true,
    ports: ["80:80", "81:81"],
    mem_limit: "1g",
  });
  assert.deepEqual(await service("--privileged=false --net host"), { network_mode: "host" });
  // What goes after the image is for the container.
  const { services } = await read("docker run -- app -p 80:80 --rm");
  assert.deepEqual(services.app, { image: "app", command: ["-p", "80:80", "--rm"] });
});

test("groups what Compose has in groups", async () => {
  const cases = {
    "--health-cmd 'curl -f localhost' --health-retries 3 --health-timeout 5s": {
      healthcheck: { test: "curl -f localhost", retries: 3, timeout: "5s" },
    },
    "--no-healthcheck": { healthcheck: { disable: true } },
    "--log-driver json-file --log-opt max-size=10m": {
      logging: { driver: "json-file", options: { "max-size": "10m" } },
    },
    "--ulimit nofile=1024:2048 --ulimit nproc=3": { ulimits: { nofile: { soft: 1024, hard: 2048 }, nproc: 3 } },
    "--device-read-bps /dev/sda:1mb --blkio-weight 300": {
      blkio_config: { device_read_bps: [{ path: "/dev/sda", rate: "1mb" }], weight: 300 },
    },
    "--gpus all": { gpus: "all" },
    "--gpus 2": { gpus: [{ count: 2 }] },
    "--gpus all,capabilities=utility": { gpus: [{ count: "all", capabilities: ["utility"] }] },
    "--gpus '\"device=0,2\",capabilities=utility'": { gpus: [{ device_ids: ["0", "2"], capabilities: ["utility"] }] },
    "--entrypoint ''": { entrypoint: [] },
    "--entrypoint sh": { entrypoint: ["sh"] },
    "--stop-timeout 30": { stop_grace_period: "30s" },
    "--add-host a:1.2.3.4 --add-host b=[::1]": { extra_hosts: ["a=1.2.3.4", "b=[::1]"] },
    "--cpus 1.5 --cpu-shares 512": { cpus: 1.5, cpu_shares: 512 },
    "-e A -e B= -e C=1 -e D=x=y -l one": {
      environment: { A: null, B: "", C: "1", D: "x=y" },
      labels: { one: "" },
    },
    "--cap-add SYS_TIME --cap-add SYS_TIME": { cap_add: ["SYS_TIME"] },
    "--env-file .env --env-file b.env": {
      env_file: [
        { path: ".env", format: "raw" },
        { path: "b.env", format: "raw" },
      ],
    },
  };
  for (const [options, expected] of Object.entries(cases)) assert.deepEqual(await service(options), expected, options);
});

test("keeps the folders and the names of the volumes", async () => {
  const cases = [
    '-v "$(pwd)/a b":/x -v $PWD:/y -v ${PWD}/z:/z:ro',
    "-v /only -v ~/c:/c -v C:\\data\\x:/d:ro -v ${DATA:-/srv}:/e",
  ];
  assert.deepEqual((await service(cases[0])).volumes, ["./a b:/x", ".:/y", "./z:/z:ro"]);
  assert.deepEqual((await service(cases[1])).volumes, ["/only", "~/c:/c", "C:/data/x:/d:ro", "${DATA:-/srv}:/e"]);
  const { services, volumes } = await read(
    "docker run -v data:/a --mount type=bind,src=$PWD/x,dst=/b,readonly " +
      "--mount 'source=nfs,target=/c,volume-driver=local,\"volume-opt=o=addr=1.2.3.4,rw\"' " +
      "--mount type=tmpfs,target=/t,tmpfs-mode=1770,tmpfs-size=64m app",
  );
  assert.deepEqual(services.app.volumes, [
    "data:/a",
    { type: "bind", source: "./x", target: "/b", read_only: true, bind: { create_host_path: false } },
    { type: "volume", source: "nfs", target: "/c" },
    { type: "tmpfs", target: "/t", tmpfs: { mode: 0o1770, size: "64m" } },
  ]);
  assert.deepEqual(volumes, {
    data: { name: "data" },
    nfs: { name: "nfs", driver: "local", driver_opts: { o: "addr=1.2.3.4,rw" } },
  });
});

test("reads the options of --mount that make a folder or give labels", async () => {
  const { services, volumes } = await read(
    "docker run --mount type=bind,src=/a,dst=/b,bind-create-src " +
      "--mount type=volume,src=data,dst=/d,volume-label=team=web,volume-label=old app",
  );
  assert.deepEqual(services.app.volumes, [
    { type: "bind", source: "/a", target: "/b", bind: { create_host_path: true } },
    { type: "volume", source: "data", target: "/d" },
  ]);
  assert.deepEqual(volumes, { data: { name: "data", labels: { team: "web", old: "" } } });
  // Without a name, the volume is not in the file, so nothing can have its labels.
  await assert.rejects(
    convert("docker run --mount type=volume,dst=/d,volume-label=a app"),
    /"volume-label" of --mount has no equivalent/,
  );
});

test("uses the networks that are there, and makes the ones that the commands make", async () => {
  const simple = await read("docker run --network one app");
  assert.deepEqual(simple.services.app.networks, ["one"]);
  assert.deepEqual(simple.networks, { one: { external: true } });
  const { services, networks } = await read(
    "docker network create two; docker run --ip 10.0.0.2 --network-alias db --network two " +
      "--network name=three,alias=x,gw-priority=1 app",
  );
  assert.deepEqual(services.app.networks, {
    two: { ipv4_address: "10.0.0.2", aliases: ["db"] },
    three: { aliases: ["x"], gw_priority: 1 },
  });
  assert.deepEqual(networks, { two: { name: "two" }, three: { external: true } });
});

test("puts several commands in one file, and connects them", async () => {
  const { services } = await read(`# the database
    $ docker pull postgres
    $ docker run --name db postgres:17 # and the rest
    docker run --link db:base --link other --volumes-from db:ro me/my_app:2
    sudo docker container run --network container:db me/my_app`);
  assert.deepEqual(services, {
    db: { image: "postgres:17", container_name: "db" },
    my_app: {
      image: "me/my_app:2",
      volumes_from: ["db:ro"],
      links: ["db:base"],
      external_links: ["other"],
    },
    "my_app-2": { image: "me/my_app", network_mode: "service:db" },
  });
});

test("connects a container that uses the processes or the memory of another", async () => {
  const { services } = await read(`docker run --name db postgres
    docker run --pid container:db --ipc container:db app
    docker run --pid container:other --ipc host web`);
  // With service:, Compose starts db first.
  assert.deepEqual(services.app, { image: "app", pid: "service:db", ipc: "service:db" });
  assert.deepEqual(services.web, { image: "web", pid: "container:other", ipc: "host" });
});

test("tells what is a variable from what only has a $", async () => {
  const { environment } = await service(`-e A=$HOME -e B='$HOME' -e C="\${X:-1}" -e D="a\\$b" -e E=$'a$b\\n'`);
  assert.deepEqual(environment, { A: "${HOME}", B: "$$HOME", C: "${X:-1}", D: "a$$b", E: "a$$b\n" });
  await assert.rejects(convert("docker run -u $(id -u) app"), /The shell changes \$\(id -u\)/);
  await assert.rejects(convert('docker run -e A="$(cat "a b")" app'), /changes \$\(cat "a b"\) for/);
  await assert.rejects(convert('docker run -l "rule=Host(`a.b`)" app'), /The shell changes `a\.b`/);
});

test("explains what Compose does not have", async () => {
  assert.match(
    await convert("docker run --rm -P app"),
    /^# --rm: .+\n# Compose has no equivalent of --publish-all\.\n/,
  );
  assert.match(await dockerRun.run({ text: "docker run -P app" }, "es"), /^# Compose no tiene equivalente/);
  assert.match(await convert("docker run --sig-proxy=false app"), /^# Compose has no equivalent of --sig-proxy\./);
  assert.doesNotMatch(await convert("docker run --sig-proxy app"), /#/);
});

test("reads commands copied from Windows, or with a space after the \\", async () => {
  for (const end of ["\\ ", "`", "^", "\\\r"]) {
    const { services } = await read(`docker run ${end}\n  -v %cd%/a:/a ${end}\n  app`);
    assert.deepEqual(services.app.volumes, ["./a:/a"], end);
  }
});

test("explains what is wrong", async () => {
  const wrong = {
    "docker ps": /has to start with docker run.*"docker ps"/,
    "docker run -p 80:80\nnginx": /name of the image is missing/,
    "docker run --colour app": /does not have the option --colour/,
    "docker run -tz app": /does not have the option -z/,
    "docker run --name": /--name needs a value/,
    "docker run --tty=maybe app": /true or false/,
    "docker run --ulimit nofile app": /nofile=1024:2048/,
    "docker run --ip 1.2.3.4 app": /network of your own/,
    "docker run --mount type=bind,src=/a app": /needs a target/,
    "docker run --mount type=bind,dst=/a,size=1 app": /"size" of --mount/,
    "docker run --network name=a,b=1 app": /"b" of --network/,
    "docker run app | grep x": /only the docker command: "\|"/,
    "docker pull app": /no docker run command/,
    "docker network create --subnet 10.0.0.0/8 a": /only reads the name/,
    " ": /Paste a docker run command/,
  };
  for (const [text, error] of Object.entries(wrong)) await assert.rejects(convert(text), error, text);
});
