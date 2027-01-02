const { defineConfig, globalIgnores } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

const PRESSABLE_STYLE =
  "NativeWind drops function styles on Pressable. Style a child View from render-prop children instead.";

module.exports = defineConfig([
  ...expoConfig,
  {
    rules: {
      // TypeScript already checks these, and the rule cannot read React Native's typed exports.
      "import/namespace": "off",
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "JSXOpeningElement[name.name='Pressable'] > JSXAttribute[name.name='style'] ArrowFunctionExpression",
          message: PRESSABLE_STYLE,
        },
        {
          selector: "Property[key.name='transform'] > Identifier[name='undefined']",
          message: "Never pass `transform: undefined` on Fabric. Pass zero offsets.",
        },
      ],
    },
  },
  globalIgnores([".expo/**", "dist/**", "node_modules/**"]),
]);
