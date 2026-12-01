/** Production stand-in: the offline demo client is only bundled when NEXT_PUBLIC_DEMO_DATA=1. */
export function demoClient(): never {
  throw new Error("Demo client is not available in this build");
}
