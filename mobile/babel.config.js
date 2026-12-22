module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [
    // Drizzle SQLite migrations are .sql files bundled as strings.
    ['inline-import', { extensions: ['.sql'] }],
    [
      'module-resolver',
      {
        root: ['./'],
        extensions: ['.ios.js', '.android.js', '.js', '.ts', '.tsx', '.json'],
        alias: { '@': './src' },
      },
    ],
  ],
};
