/** @type {import('prettier').Config} */
module.exports = {
  // Formatting Options
  semi: true,
  singleQuote: true,
  tabWidth: 2,
  useTabs: false,
  trailingComma: 'es5',

  // Line Length
  printWidth: 120,

  // Quotes and Brackets
  bracketSpacing: true,
  arrowParens: 'avoid',
  quoteProps: 'as-needed',

  // Prose formatting
  proseWrap: 'preserve',

  // File-specific overrides
  overrides: [
    {
      files: '*.md',
      options: {
        printWidth: 80,
        proseWrap: 'always',
      },
    },
    {
      files: '*.json',
      options: {
        printWidth: 120,
        tabWidth: 2,
      },
    },
    {
      files: ['*.yml', '*.yaml'],
      options: {
        singleQuote: false,
        tabWidth: 2,
      },
    },
  ],
};
