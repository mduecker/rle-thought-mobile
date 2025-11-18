/**
 * ESLint configuration for rle-starter
 *
 * A simplified Node.js/TypeScript focused config based on @antfu/eslint-config
 * This provides strict TypeScript safety without React/Next.js dependencies
 */

import antfu from '@antfu/eslint-config';
import prettierConfig from 'eslint-config-prettier';
import enforceLoggerArguments from './eslint-rules/enforce-logger-arguments.js';
import requireLogger from './eslint-rules/require-logger.js';

export default antfu(
  // ═══════════════════════════════════════════════════════════════════════════
  // BASE CONFIGURATION
  // ═══════════════════════════════════════════════════════════════════════════
  {
    // Enable TypeScript support with type-aware rules
    typescript: {
      parserOptions: {
        project: true, // Auto-detect tsconfig.json
      },
    },

    // Configuration flags
    lessOpinionated: true,
    isInEditor: false,

    // Disable antfu's stylistic rules since we use Prettier
    stylistic: false,

    // Enable formatters for specific file types
    formatters: {
      markdown: 'prettier',
    },

    // Files and directories to ignore
    ignores: ['node_modules', 'dist', 'build', 'results', '*.config.js', '*.config.mjs', '**/*.md'],
  },

  // Disable rules that conflict with Prettier
  prettierConfig,

  // ═══════════════════════════════════════════════════════════════════════════
  // MAIN RULES CONFIGURATION
  // ═══════════════════════════════════════════════════════════════════════════
  {
    // Plugin definitions for custom rules
    plugins: {
      logger: {
        rules: {
          'prefer-custom-logger': requireLogger,
          'enforce-logger-arguments': enforceLoggerArguments,
        },
      },
    },

    rules: {
      // ─────────────────────────────────────────────────────────────────────
      // TYPESCRIPT SAFETY OVERRIDES
      // Override antfu's permissive defaults with stricter type safety
      // ─────────────────────────────────────────────────────────────────────
      'ts/no-explicit-any': 'error', // Prevent 'any' type usage
      'ts/no-namespace': 'error', // Enforce ES modules over namespaces
      'ts/no-empty-object-type': 'error', // Prevent empty object types {}

      // ─────────────────────────────────────────────────────────────────────
      // GENERAL CODE QUALITY
      // ─────────────────────────────────────────────────────────────────────
      'prefer-const': 'warn',
      'no-undef': 'warn',
      'import/no-unresolved': 'off', // Handled by TypeScript
      'regexp/no-unused-capturing-group': 'warn',

      // ─────────────────────────────────────────────────────────────────────
      // CONSOLE & DEBUGGING
      // ─────────────────────────────────────────────────────────────────────
      'no-console': ['error', { allow: ['warn', 'error', 'info'] }],

      // ─────────────────────────────────────────────────────────────────────
      // LOGGER ENFORCEMENT
      // Enforce structured logging via @packages/telemetry logger
      // ─────────────────────────────────────────────────────────────────────
      'logger/prefer-custom-logger': 'warn', // Prefer logger over console.error/warn/info
      'logger/enforce-logger-arguments': 'error', // Enforce correct logger.error(msg, error, ctx) signature

      // ─────────────────────────────────────────────────────────────────────
      // ESLINT COMMENTS
      // ─────────────────────────────────────────────────────────────────────
      'eslint-comments/no-unlimited-disable': 'off',
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // TYPE-AWARE RULES (SOURCE FILES ONLY)
  // These rules require TypeScript compilation and are performance-intensive
  // ═══════════════════════════════════════════════════════════════════════════
  {
    files: ['src/**/*.ts'],
    languageOptions: {
      parserOptions: {
        project: true,
      },
    },
    rules: {
      // Prevent unsafe type operations
      'ts/no-unsafe-assignment': 'error',
      'ts/no-unsafe-member-access': 'off',
      'ts/no-unsafe-call': 'error',
      'ts/no-unsafe-return': 'error',
      'ts/no-unsafe-argument': 'error',
      'ts/no-floating-promises': 'error', // Require proper promise handling
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // MARKDOWN FILES - DISABLE TYPE-AWARE LINTING
  // ═══════════════════════════════════════════════════════════════════════════
  {
    files: ['**/*.md/**'],
    languageOptions: {
      parserOptions: {
        project: null,
      },
    },
    rules: {
      // Disable all type-aware rules for markdown code blocks
      'ts/no-unsafe-assignment': 'off',
      'ts/no-unsafe-member-access': 'off',
      'ts/no-unsafe-call': 'off',
      'ts/no-unsafe-return': 'off',
      'ts/no-unsafe-argument': 'off',
      'ts/no-floating-promises': 'off',
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // GLOBAL RULE OVERRIDES
  // ═══════════════════════════════════════════════════════════════════════════
  {
    rules: {
      'antfu/no-top-level-await': 'off', // Allow top-level await
      'ts/consistent-type-definitions': ['error', 'type'], // Prefer 'type' over 'interface'
      'ts/no-use-before-define': 'off', // Allow function hoisting
      'no-case-declarations': 'off',
      'node/prefer-global/process': 'off', // Allow process.env usage
    },
  }
);
