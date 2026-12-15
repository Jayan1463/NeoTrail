module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: ['@ceraph/react-native-mcp/babel-plugin'],
  };
};
