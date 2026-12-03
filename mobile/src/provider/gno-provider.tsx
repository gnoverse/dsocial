import { useMemo } from "react";
import { GnoNativeApi, useGnoNativeContext } from "@gnolang/gnonative";
import { useDemo } from "@gno/demo/use-demo";
import { createFakeGno } from "@gno/demo/fake-gno";

/** gnonative, or in demo mode the fake one over the demo's world. Use it instead of useGnoNativeContext. */
export const useGno = (): { gnonative: GnoNativeApi } => {
  const real = useGnoNativeContext();
  const world = useDemo((s) => s.world);
  const gnonative = useMemo(() => (world ? createFakeGno(world) : real.gnonative), [world, real.gnonative]);
  return { gnonative };
};
