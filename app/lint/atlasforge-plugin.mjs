const MESSAGE =
  "This drops an error the user never sees. Load engine data with useEngine (from @/use-engine), which keeps the " +
  "error to show, or put String(err) in the screen's notice. If the error belongs to a caller, rethrow it.";

const isFunction = (node) => node && (node.type === "ArrowFunctionExpression" || node.type === "FunctionExpression");

const noIgnoredErrors = {
  meta: {
    type: "problem",
    docs: { description: "An error handler must take the error: a failed engine call has to reach the screen." },
  },
  create(context) {
    return {
      CallExpression(node) {
        const { callee } = node;
        if (callee.type !== "MemberExpression" || callee.property.type !== "Identifier") return;
        const method = callee.property.name;
        const handler = method === "catch" ? node.arguments[0] : method === "then" ? node.arguments[1] : null;
        if (isFunction(handler) && handler.params.length === 0) context.report({ node: handler, message: MESSAGE });
      },
      CatchClause(node) {
        if (!node.param) context.report({ node, message: MESSAGE });
      },
    };
  },
};

export default {
  meta: { name: "atlasforge" },
  rules: { "no-ignored-errors": noIgnoredErrors },
};
