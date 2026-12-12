module.exports = {
  preset: '@react-native/jest-preset',
  testMatch: ['**/__tests__/**/*.test.[jt]s?(x)'],
  // Slow CI runners need more than Jest's default 5 s for hooks that mount the whole app.
  testTimeout: 30000,
};
