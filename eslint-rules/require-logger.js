/**
 * Forbid console.error/warn/info in non-test/story files and suggest logger.
 * Provides autofix for console.info() -> logger.info().
 */
export default {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow console.error/warn/info; use logger instead',
    },
    schema: [],
    fixable: 'code',
    messages: {
      noConsole: 'Use logger.{{method}} instead of console.{{method}}.',
    },
  },
  create(context) {
    const filename = context.getFilename();
    // Allow in tests and stories
    const isTestOrStory = /\.test\.|\.spec\.|__tests__|\.stories\./.test(filename);

    const getProgramNode = () => context.getSourceCode().ast;
    const hasLoggerImport = () => {
      const program = getProgramNode();
      for (const stmt of program.body) {
        if (stmt.type === 'ImportDeclaration' && stmt.source.value === '@packages/telemetry') {
          // Ensure logger is imported
          if (
            stmt.specifiers.some(
              s =>
                s.type === 'ImportSpecifier' &&
                s.imported &&
                s.imported.type === 'Identifier' &&
                s.imported.name === 'logger'
            )
          ) {
            return true;
          }
        }
      }
      return false;
    };
    const getLastImportOrDirectiveNode = () => {
      const program = getProgramNode();
      let lastNode = null;
      for (const stmt of program.body) {
        if (stmt.type === 'ImportDeclaration') lastNode = stmt;
      }
      if (lastNode) return lastNode;
      // If there are no imports, place after any "use ..." directives
      for (const stmt of program.body) {
        if (
          stmt.type === 'ExpressionStatement' &&
          // espree/babel set a "directive" property for prologue directives
          // but to be safe also check for a string literal expression
          (Object.prototype.hasOwnProperty.call(stmt, 'directive') ||
            (stmt.expression && stmt.expression.type === 'Literal' && typeof stmt.expression.value === 'string'))
        ) {
          lastNode = stmt;
        } else {
          break;
        }
      }
      return lastNode;
    };

    return {
      CallExpression(node) {
        const callee = node.callee;
        if (
          callee &&
          callee.type === 'MemberExpression' &&
          callee.object &&
          callee.object.type === 'Identifier' &&
          callee.object.name === 'console' &&
          callee.property &&
          callee.property.type === 'Identifier' &&
          (callee.property.name === 'error' || callee.property.name === 'warn' || callee.property.name === 'info')
        ) {
          if (isTestOrStory) return;

          const method = callee.property.name;
          const source = context.getSourceCode();
          const args = node.arguments;

          // We only provide autofix for info to avoid altering error/warn signatures incorrectly.
          const provideFix = method === 'info';

          context.report({
            node: callee.property,
            messageId: 'noConsole',
            data: { method },
            fix: provideFix
              ? fixer => {
                  const fixes = [];

                  // Replace `console.info` -> `logger.info`
                  fixes.push(fixer.replaceTextRange([callee.object.range[0], callee.object.range[1]], 'logger'));

                  // Build new argument list text
                  const getText = n => source.getText(n);
                  let newArgsText = '';
                  if (args.length === 0) {
                    newArgsText = '';
                  } else if (args.length === 1) {
                    newArgsText = getText(args[0]);
                  } else {
                    const messageText = getText(args[0]);
                    if (args.length === 2) {
                      const second = args[1];
                      if (second.type === 'ObjectExpression') {
                        newArgsText = `${messageText}, ${getText(second)}`;
                      } else if (second.type === 'Identifier') {
                        newArgsText = `${messageText}, { ${second.name}: ${second.name} }`;
                      } else {
                        newArgsText = `${messageText}, { value: ${getText(second)} }`;
                      }
                    } else {
                      // 3+ args -> bundle into a context object
                      const ctxProps = args.slice(1).map((arg, idx) => {
                        if (arg.type === 'Identifier') return `${arg.name}: ${arg.name}`;
                        return `arg${idx + 1}: ${getText(arg)}`;
                      });
                      newArgsText = `${messageText}, { ${ctxProps.join(', ')} }`;
                    }
                  }

                  // Replace the whole argument list
                  const openParen = node.range[0] + (source.getText(node).indexOf('(') ?? 0) + 1;
                  const closeParen = node.range[1] - 1; // before ')'
                  fixes.push(fixer.replaceTextRange([openParen, closeParen], newArgsText));

                  // Ensure import { logger } from '@packages/telemetry'
                  if (!hasLoggerImport()) {
                    const anchor = getLastImportOrDirectiveNode();
                    const importText = "\nimport { logger } from '@packages/telemetry';\n";
                    if (anchor) {
                      fixes.push(fixer.insertTextAfter(anchor, importText));
                    } else {
                      fixes.push(fixer.insertTextBefore(getProgramNode().body[0] ?? node, importText));
                    }
                  }

                  return fixes;
                }
              : undefined,
          });
        }
      },
    };
  },
};
