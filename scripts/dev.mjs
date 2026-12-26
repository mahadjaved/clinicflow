/* Runs the API and the website together. Ctrl+C stops both. */
import { spawn } from "node:child_process";

const bin = (name) => `node_modules/${name}`;
const run = (args) => spawn(process.execPath, args, { stdio: "inherit" });
const children = [
  run([bin("tsx/dist/cli.mjs"), "watch", "--clear-screen=false", "server/main.ts"]),
  run([bin("vite/bin/vite.js"), ...process.argv.slice(2)]),
];
const stop = () => children.forEach((c) => c.kill());
children.forEach((c) => c.on("exit", (code) => { stop(); process.exitCode ||= code ?? 0; }));
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
