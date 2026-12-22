module.exports = {
  root: true,
  extends: '@react-native',
  ignorePatterns: ['src/db/migrations/**', 'android/**', 'ios/**', 'coverage/**'],
  rules: {
    'react-native/no-inline-styles': 'warn',
    // `void promise` marks intentionally un-awaited calls
    'no-void': ['error', { allowAsStatement: true }],
  },
};
