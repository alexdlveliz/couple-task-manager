import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { checkPorts } from "./workflow-common.mjs";

const demoProject = "demo-shared-task-board";
const projects = [
  "chromium",
  "firefox",
  "webkit",
  "mobile-chrome",
  "mobile-safari",
].map((name, index) => ({
  name,
  appPort: 8787 + index,
  authPort: 9099 + index,
  hubPort: 9400 + index,
  loggingPort: 9500 + index,
}));

export async function checkBrowserPorts() {
  await checkPorts(
    projects.flatMap(({ appPort, authPort, hubPort, loggingPort }) => [
      appPort,
      authPort,
      hubPort,
      loggingPort,
    ]),
  );
}

export async function runBrowserProjects(supervisor, workDir) {
  const results = await Promise.allSettled(
    projects.map((project) => runProject(supervisor, workDir, project)),
  );
  const failures = results.flatMap((result, index) =>
    result.status === "rejected"
      ? [`${projects[index].name}: ${result.reason.message}`]
      : [],
  );
  if (failures.length) throw new Error(failures.join("\n"));
}

async function runProject(
  supervisor,
  workDir,
  { name, appPort, authPort, hubPort, loggingPort },
) {
  const state = join(workDir, name);
  const assets = join(state, "assets");
  const firebaseConfig = join(state, "firebase.json");
  const authHost = `127.0.0.1:${authPort}`;
  const reportDir = resolve("test-results", name);
  mkdirSync(state, { recursive: true });
  mkdirSync(reportDir, { recursive: true });
  writeFileSync(
    firebaseConfig,
    JSON.stringify({
      emulators: {
        auth: { host: "127.0.0.1", port: authPort },
        hub: { host: "127.0.0.1", port: hubPort },
        logging: { host: "127.0.0.1", port: loggingPort },
        ui: { enabled: false },
        singleProjectMode: true,
      },
    }),
  );

  const authName = `${name} Auth emulator`;
  const auth = supervisor.start(
    authName,
    [
      "exec",
      "firebase",
      "emulators:start",
      "--only",
      "auth",
      "--project",
      demoProject,
      "--config",
      firebaseConfig,
    ],
    { env: { TMPDIR: state, TMP: state, TEMP: state } },
  );
  const authStopped = watch(auth, authName);
  const guarded = (operation, ...services) =>
    Promise.race([operation, authStopped, ...services]);
  const localDB = ["--env", "local", "--local", "--persist-to", state];

  await guarded(
    Promise.all([
      supervisor.ready(authName, auth, authPort),
      supervisor.step(`${name} build`, ["run", "build", "--outDir", assets], {
        env: { VITE_FIREBASE_AUTH_EMULATOR_HOST: authHost },
      }),
      supervisor.step(`${name} local migrations`, [
        "exec",
        "wrangler",
        "d1",
        "migrations",
        "apply",
        "DB",
        ...localDB,
      ]),
    ]),
  );
  await guarded(
    supervisor.step(`${name} local fixtures`, ["run", "seed:local"], {
      env: {
        FIREBASE_AUTH_EMULATOR_HOST: authHost,
        TEST_D1_PERSIST_PATH: state,
      },
    }),
  );

  const previewName = `${name} Worker preview`;
  const preview = supervisor.start(previewName, [
    "exec",
    "wrangler",
    "dev",
    ...localDB,
    "--port",
    String(appPort),
    "--inspector-port",
    "0",
    "--assets",
    assets,
    "--var",
    `FIREBASE_AUTH_EMULATOR_HOST:${authHost}`,
  ]);
  const previewStopped = watch(preview, previewName);
  await guarded(
    supervisor.ready(previewName, preview, appPort),
    previewStopped,
  );
  await guarded(
    supervisor.step(
      `${name} test:browser`,
      [
        "run",
        "test:browser",
        "--project",
        name,
        "--reporter",
        "dot,json",
        "--output",
        join(reportDir, "artifacts"),
      ],
      {
        env: {
          TEST_APP_URL: `http://127.0.0.1:${appPort}`,
          TEST_AUTH_URL: `http://${authHost}`,
          TEST_D1_PERSIST_PATH: state,
          PLAYWRIGHT_JSON_OUTPUT_FILE: join(reportDir, "report.json"),
        },
        output: "inherit",
      },
    ),
    previewStopped,
  );
}

function watch(child, name) {
  const stopped = new Promise((_, reject) => {
    child.once("error", () => reject(new Error(`${name} could not start.`)));
    child.once("exit", () =>
      reject(new Error(`${name} stopped unexpectedly.`)),
    );
  });
  // Attach a handler before starting any other operations.
  void stopped.catch(() => {});
  return stopped;
}
