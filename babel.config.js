module.exports = function (api) {
  api.cache(true);
  // babel-preset-expo adds the react-native-worklets plugin automatically when
  // the package is installed, which VisionCamera frame outputs need.
  return { presets: ['babel-preset-expo'] };
};
