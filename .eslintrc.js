module.exports = {
  root: true,
  extends: '@react-native',
  rules: {
    'react-native/no-inline-styles': 'off', // theme-dependent styles are computed inline on purpose
    'no-bitwise': 'off', // used by the deterministic string hash
  },
};
