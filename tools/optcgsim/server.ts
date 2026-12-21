import { startBridge } from "./bridge.js";

function flag(name: string, fallback: string): string {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1]! : fallback;
}

const blind = flag("blind", "");
const bridge = await startBridge({
  port: Number(flag("port", "7788")),
  ...(flag("model", "") ? { modelPath: flag("model", "") } : {}),
  ...(flag("adapters", "") ? { adapterDir: flag("adapters", "") } : {}),
  ...(flag("record", "") ? { recordDir: flag("record", "") } : {}),
  ...(blind === "p1" || blind === "p2" ? { blind } : {}),
  offline: process.argv.includes("--offline"),
  log: (line) => {
    console.log(line);
  },
});
console.log(`OPTCGSim bridge on ${bridge.info.url} with ${bridge.info.model}`);
