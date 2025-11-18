/**
 * Enforce correct argument syntax for logger.info/warn/error calls.
 *
 * Requirements:
 * - logger.info(message: string, context?: object)
 * - logger.warn(message: string, context?: object)
 * - logger.error(message: string, errorOrUndefined: Error|undefined, context?: object)
 *
 * Prevent common mistake:
 * - logger.error('msg', { ctx })  -> should be logger.error('msg', undefined, { ctx })
 */
export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Enforce logger argument syntax: info/warn (message[, context]), error (message, error|undefined[, context])',
    },
    schema: [],
    fixable: 'code',
    messages: {
      firstArgString: 'First argument to logger.{{method}} must be a string message.',
      infoWarnTooManyArgs: 'logger.{{method}} accepts at most 2 arguments: (message, context?).',
      errorSecondArgRequired: 'logger.error requires an explicit second argument: an Error or undefined.',
      errorSecondMustBeErrorOrUndefined:
        'Second argument to logger.error must be an Error or undefined. Pass context as the third argument.',
      errorTooManyArgs: 'logger.error accepts at most 3 arguments: (message, error|undefined, context?).',
      contextMustBeObject: 'Context argument for logger.{{method}} should be an object.',
    },
  },
  create(context) {
    const isLoggerMemberCall = node =>
      node &&
      node.type === 'CallExpression' &&
      node.callee &&
      node.callee.type === 'MemberExpression' &&
      node.callee.object &&
      node.callee.object.type === 'Identifier' &&
      node.callee.object.name === 'logger' &&
      node.callee.property &&
      node.callee.property.type === 'Identifier' &&
      (node.callee.property.name === 'info' ||
        node.callee.property.name === 'warn' ||
        node.callee.property.name === 'error');

    const isStringLike = expr => {
      if (!expr) return false;
      if (expr.type === 'Literal') return typeof expr.value === 'string';
      if (expr.type === 'TemplateLiteral') return true; // allow template strings
      // Allow variables/calls assumed to be string-typed (avoid false positives without type info)
      if (expr.type === 'Identifier' || expr.type === 'CallExpression' || expr.type === 'MemberExpression') return true;
      return false;
    };

    const isUndefined = expr => expr && expr.type === 'Identifier' && expr.name === 'undefined';

    const isErrorLike = expr => {
      if (!expr) return false;
      // new Error() or new CustomError()
      if (expr.type === 'NewExpression') {
        if (expr.callee.type === 'Identifier')
          return expr.callee.name.endsWith('Error') || expr.callee.name === 'Error';
        if (expr.callee.type === 'MemberExpression' && expr.callee.property.type === 'Identifier')
          return expr.callee.property.name.endsWith('Error');
      }
      // common error variable names
      if (expr.type === 'Identifier')
        return expr.name === 'error' || expr.name === 'err' || expr.name.endsWith('Error');
      // allow conditional/optional chaining around error variables
      if (expr.type === 'ConditionalExpression') return isErrorLike(expr.consequent) || isErrorLike(expr.alternate);
      if (expr.type === 'LogicalExpression') return isErrorLike(expr.left) || isErrorLike(expr.right);
      return false;
    };

    const isObjectLike = expr =>
      !!expr &&
      (expr.type === 'ObjectExpression' ||
        expr.type === 'Identifier' ||
        expr.type === 'CallExpression' ||
        expr.type === 'MemberExpression');

    const makeFixAddUndefinedAsSecondArg = (callNode, secondArgNode) => fixer => {
      if (secondArgNode) {
        // Insert "undefined, " right before the current second argument
        return fixer.insertTextBefore(secondArgNode, 'undefined, ');
      }
      // No second argument exists -> append ', undefined'
      const firstArg = callNode.arguments[0];
      return fixer.insertTextAfter(firstArg, ', undefined');
    };

    return {
      CallExpression(node) {
        if (!isLoggerMemberCall(node)) return;

        const method = node.callee.property.name;
        const args = node.arguments;

        // Common: first argument must be a string
        if (!args[0] || !isStringLike(args[0])) {
          context.report({ node: args[0] ?? node.callee.property, messageId: 'firstArgString', data: { method } });
          return;
        }

        if (method === 'info' || method === 'warn') {
          if (args.length > 2) {
            context.report({ node, messageId: 'infoWarnTooManyArgs', data: { method } });
            return;
          }
          if (args[1] && !isObjectLike(args[1]) && !isUndefined(args[1])) {
            context.report({ node: args[1], messageId: 'contextMustBeObject', data: { method } });
          }
          return;
        }

        // method === 'error'
        if (args.length === 1) {
          context.report({
            node,
            messageId: 'errorSecondArgRequired',
            fix: fixer => makeFixAddUndefinedAsSecondArg(node)(fixer),
          });
          return;
        }

        if (args.length > 3) {
          context.report({ node, messageId: 'errorTooManyArgs' });
          return;
        }

        const second = args[1];
        const third = args[2];

        // Disallow object literal as second arg (common bug) – offer autofix to insert undefined
        if (second && second.type === 'ObjectExpression') {
          context.report({
            node: second,
            messageId: 'errorSecondMustBeErrorOrUndefined',
            fix: fixer => makeFixAddUndefinedAsSecondArg(node, second)(fixer),
          });
          return;
        }

        // Second must be error-like or explicit undefined
        if (!isUndefined(second) && !isErrorLike(second)) {
          context.report({ node: second, messageId: 'errorSecondMustBeErrorOrUndefined' });
          return;
        }

        // Third, if provided, should be object-like
        if (third && !isObjectLike(third)) {
          context.report({ node: third, messageId: 'contextMustBeObject', data: { method } });
        }
      },
    };
  },
};
