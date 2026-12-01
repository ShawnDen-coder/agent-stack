// Redirect only the consumer's package import. The wrapper re-exports the real
// module's other bindings and loads the original file at its unchanged URL.
import { registerHooks } from "node:module";

const entry = JSON.stringify(process.env.REVIEW_MESSAGE_ENTRY);
const source = `
  import * as original from ${entry};
  export * from ${entry};
  export default original.default;
  export const message = ${JSON.stringify(process.env.REVIEW_MESSAGE_VALUE)};
`;
const wrapper = `data:text/javascript,${encodeURIComponent(source)}`;
registerHooks({
  resolve(specifier, context, nextResolve) {
    const result = nextResolve(specifier, context);
    if (
      specifier === "web-message" &&
      result.url === process.env.REVIEW_MESSAGE_ENTRY
    )
      return { url: wrapper, shortCircuit: true };
    return result;
  },
});
