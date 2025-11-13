/**
 * Parse command-line arguments for RL environment runs
 *
 * Supports both flag-based and positional argument styles:
 * - Flag style: `--env=banker-bench --method=passAt --k=5 --consensus=3 --consensus-strategy=majority`
 * - Positional style: `banker-bench passAt 5 3 majority`
 * - Mixed style: `banker-bench passAt --k=5 --consensus=3`
 *
 * @returns Parsed configuration with environment name, evaluation method, k value, and consensus settings
 */
export const parseRunnerArgs = (): {
  environment: string;
  method: 'run' | 'passAt';
  passK: number;
  consensusN: number;
  consensusStrategy: 'unanimous' | 'majority';
} => {
  const parseFlagValue = (input: string) => {
    const [, value = ''] = input.split('=');
    return value;
  };

  const parseMethodValue = (value: string | undefined): ('run' | 'passAt') | undefined =>
    value === 'run' || value === 'passAt' ? value : undefined;

  const parsePositiveInteger = (value: string | undefined) => {
    if (!value) {
      return undefined;
    }
    const parsedValue = Number.parseInt(value, 10);
    return Number.isNaN(parsedValue) || parsedValue <= 0 ? undefined : parsedValue;
  };

  const parseStrategyValue = (value: string | undefined): ('unanimous' | 'majority') | undefined => {
    if (value === 'unanimous' || value === 'majority') {
      return value;
    }
    return undefined;
  };

  const initialState = {
    env: '',
    method: 'run' as 'run' | 'passAt',
    k: 1,
    consensusN: 1,
    consensusStrategy: 'unanimous' as 'unanimous' | 'majority',
    positional: [] as string[],
  };

  // Parse all flags and collect positional arguments
  const parsedState = process.argv.slice(2).reduce<typeof initialState>((state, arg) => {
    if (arg.startsWith('--env=')) {
      const envValue = parseFlagValue(arg);
      return envValue ? { ...state, env: envValue } : state;
    }

    if (arg.startsWith('--method=')) {
      const methodValue = parseMethodValue(parseFlagValue(arg));
      return methodValue ? { ...state, method: methodValue } : state;
    }

    if (arg.startsWith('--k=')) {
      const kValue = parsePositiveInteger(parseFlagValue(arg));
      return kValue ? { ...state, k: kValue } : state;
    }

    if (arg.startsWith('--consensus=')) {
      const consensusValue = parsePositiveInteger(parseFlagValue(arg));
      return consensusValue ? { ...state, consensusN: consensusValue } : state;
    }

    if (arg.startsWith('--consensus-strategy=')) {
      const consensusStrategy = parseStrategyValue(parseFlagValue(arg));
      return consensusStrategy ? { ...state, consensusStrategy } : state;
    }

    return arg.startsWith('--') ? state : { ...state, positional: [...state.positional, arg] };
  }, initialState);

  // Parse positional arguments in order: [environment, method?, k?, consensus?, strategy?]
  const positionalQueue = [...parsedState.positional];
  const positionalEnvironment = positionalQueue.shift() ?? '';

  const positionalMethodCandidate = parseMethodValue(positionalQueue[0]);
  const remainingAfterMethod = positionalMethodCandidate ? positionalQueue.slice(1) : positionalQueue;

  const positionalKCandidate = parsePositiveInteger(remainingAfterMethod[0]);
  const remainingAfterK = positionalKCandidate !== undefined ? remainingAfterMethod.slice(1) : remainingAfterMethod;

  const positionalConsensusCandidate = parsePositiveInteger(remainingAfterK[0]);
  const remainingAfterConsensus =
    positionalConsensusCandidate !== undefined ? remainingAfterK.slice(1) : remainingAfterK;

  const positionalStrategyCandidate = parseStrategyValue(remainingAfterConsensus[0]);

  const resolvedEnvironment = parsedState.env || positionalEnvironment;
  const resolvedMethod = positionalMethodCandidate ?? parsedState.method;
  const resolvedK = positionalKCandidate ?? parsedState.k;
  const resolvedConsensusN = positionalConsensusCandidate ?? parsedState.consensusN;
  const resolvedConsensusStrategy = positionalStrategyCandidate ?? parsedState.consensusStrategy;

  return {
    environment: resolvedEnvironment,
    method: resolvedMethod,
    passK: resolvedK,
    consensusN: resolvedConsensusN,
    consensusStrategy: resolvedConsensusStrategy,
  };
};
