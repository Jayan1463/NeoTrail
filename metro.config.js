const { getDefaultConfig } = require("expo/metro-config");

const path = require("node:path");
const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push("dem", "cover");
// Use GeoTIFF's bundled ArrayBuffer decoder; React Native has no Node workers.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === "geotiff")
    return {
      type: "sourceFile",
      filePath: path.join(
        __dirname,
        "node_modules/geotiff/dist-browser/geotiff.js",
      ),
    };
  return context.resolveRequest(context, moduleName, platform);
};
module.exports = config;

// @ceraph/npm-install-staging-blocklist
{
  const ceraphMetroConfig = module.exports;
  const ceraphInstallStaging =
    /(?:^|[\\/])node_modules[\\/]@ceraph[\\/]\.react-native-mcp-[^\\/]+(?:[\\/]|$)/;
  const ceraphRuntimeErrors = /(?:^|[\\/])\.rn-errors\.json$/;
  const ceraphRecordedRuns = /(?:^|[\\/])\.ceraph[\\/]recorded-runs(?:[\\/]|$)/;
  const ceraphExistingResolver = ceraphMetroConfig.resolver || {};
  const ceraphExistingBlockList = ceraphExistingResolver.blockList;
  module.exports = {
    ...ceraphMetroConfig,
    resolver: {
      ...ceraphExistingResolver,
      blockList: [
        ...(Array.isArray(ceraphExistingBlockList)
          ? ceraphExistingBlockList
          : ceraphExistingBlockList
            ? [ceraphExistingBlockList]
            : []),
        ceraphInstallStaging,
        ceraphRuntimeErrors,
        ceraphRecordedRuns,
      ],
    },
  };
  module.exports =
    require("@ceraph/react-native-mcp/metro-config").withCeraphMetroConfig(
      module.exports,
      module.exports.projectRoot ?? __dirname,
    );
}
// @ceraph/end-npm-install-staging-blocklist
