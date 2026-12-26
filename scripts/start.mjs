/* Starts the built app. Setting NODE_ENV here works the same on Windows, macOS and Linux. */
process.env.NODE_ENV = "production";
await import("../dist-server/main.js");
