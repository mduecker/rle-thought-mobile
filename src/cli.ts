import type { DataPoint, EnvironmentConfig, RunResult, TaskResult } from '@packages/rle/framework/types';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { logger } from './telemetry';
import { DatasetLoader } from './framework/dataset';
import { run, runPrompt } from './framework/environment/runner';
import { createTravelSearchEnvironment } from './environments/travel-search/environment';
import { createMiniStripeEnvironment } from './environments/mini-stripe/environment';

// Import instrumentation to initialize Braintrust
import './instrumentation';

/**
 * Registry of available environments
 */
const ENVIRONMENTS: Record<string, (episodeId?: string) => EnvironmentConfig> = {
  'travel-search': createTravelSearchEnvironment,
  'mini-stripe': createMiniStripeEnvironment,
};

/**
 * Runs an environment on a dataset via CLI
 *
 * @param environmentName - Name of the environment to run
 * @param datasetPath - Path to dataset folder or file
 * @param passAtK - Number of runs per task (default: 1)
 * @param parallelization - Number of tasks in parallel (default: 1)
 * @param outputDir - Output directory for results (optional)
 */
export const runEnvironmentCLI = async (
  environmentName: string,
  datasetPath: string,
  passAtK: number = 1,
  parallelization: number = 1,
  outputDir?: string
): Promise<void> => {
  // Generate unique ID for this run
  const runId = randomUUID();

  logger.info(`🚀 Starting environment: ${environmentName}`);
  logger.info(`🆔 Run ID: ${runId}`);
  logger.info(`📂 Dataset: ${datasetPath}`);
  logger.info(`⚙️  Config: pass@${passAtK}, parallelization: ${parallelization}`);
  logger.info('');

  // Load environment
  const envFactory = ENVIRONMENTS[environmentName];
  if (!envFactory) {
    const availableEnvs = Object.keys(ENVIRONMENTS).join(', ');
    logger.error(`❌ Environment '${environmentName}' not found. Available environments: ${availableEnvs}`, undefined);
    throw new Error(`Environment '${environmentName}' not found`);
  }

  // Create environment instance
  const env = envFactory();
  logger.info(`✅ Loaded environment: ${env.name}`);

  // Load dataset
  let dataset: DataPoint[];
  try {
    const stats = fs.statSync(datasetPath);

    if (stats.isDirectory()) {
      logger.info('📥 Loading dataset from folder...');
      dataset = DatasetLoader.fromJSONFolder(datasetPath) as DataPoint[];
    } else if (stats.isFile()) {
      const ext = path.extname(datasetPath);
      if (ext === '.jsonl') {
        logger.info('📥 Loading dataset from JSONL file...');
        dataset = DatasetLoader.fromJSONLFile(datasetPath) as DataPoint[];
      } else if (ext === '.json') {
        logger.info('📥 Loading dataset from JSON file...');
        const fileContent = fs.readFileSync(datasetPath, 'utf-8');
        const jsonData = JSON.parse(fileContent) as unknown as DataPoint;
        dataset = [jsonData];
      } else {
        throw new Error(`Unsupported file type: ${ext}. Use .json or .jsonl`);
      }
    } else {
      throw new Error(`Invalid dataset path: ${datasetPath}`);
    }

    logger.info(`✅ Loaded ${dataset.length} task(s)`);
    logger.info('');
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error(`❌ Failed to load dataset: ${errorMessage}`, undefined);
    throw error;
  }

  // Run the dataset
  logger.info('🏃 Running tasks...');
  const startTime = Date.now();

  try {
    const results = await run(env, dataset, {
      passAtK,
      parallelization,
      onProgress: (completed: number, total: number) => {
        logger.info(`Progress: ${completed}/${total} tasks completed`);
      },
      onTaskComplete: (result: TaskResult) => {
        const status = result.bestRun.error ? '❌' : '✅';
        const reward = result.bestRun.reward.toFixed(3);
        if (result.bestRun.error) {
          logger.error(`${status} ${result.taskId}: reward=${reward}, error: ${result.bestRun.error}`, undefined);
        } else {
          logger.info(`${status} ${result.taskId}: reward=${reward}`);
        }
      },
    });

    const endTime = Date.now();
    const durationSec = (endTime - startTime) / 1000;

    logger.info('');
    logger.info('✅ Run completed!');
    logger.info('');
    logger.info('📊 Results:');
    logger.info(`   Total tasks: ${results.totalTasks}`);
    logger.info(`   Completed: ${results.completedTasks}`);
    logger.info(`   Failed: ${results.failedTasks}`);
    logger.info(`   Average reward: ${results.averageReward.toFixed(3)}`);
    logger.info(`   Duration: ${durationSec.toFixed(2)}s`);
    logger.info('');

    // Write results to output directory if specified
    if (outputDir) {
      // Create output directory with unique run ID
      const baseOutputPath = path.resolve(outputDir);
      const outputPath = path.join(baseOutputPath, runId);

      if (!fs.existsSync(outputPath)) {
        fs.mkdirSync(outputPath, { recursive: true });
      }

      // Write metadata
      const metadataPath = path.join(outputPath, 'metadata.json');
      fs.writeFileSync(
        metadataPath,
        JSON.stringify(
          {
            runId,
            environment: env.name,
            agent: {
              name: env.agent.model.modelId,
              provider: env.agent.model.provider,
            },
            config: {
              passAtK: results.metadata.passAtK,
              parallelization: results.metadata.parallelization,
            },
            summary: {
              totalTasks: results.totalTasks,
              completedTasks: results.completedTasks,
              failedTasks: results.failedTasks,
              averageReward: results.averageReward,
            },
            timestamp: {
              startTime: results.metadata.startTime,
              endTime: results.metadata.endTime,
              durationMs: results.metadata.durationMs,
            },
          },
          null,
          2
        )
      );

      // Write result.jsonl - Each line is ONE RUN (including all pass@k attempts)
      const resultPath = path.join(outputPath, 'result.jsonl');
      const resultLines: string[] = [];

      results.taskResults.forEach((taskResult: TaskResult) => {
        // Write all runs for this task (all pass@k attempts)
        taskResult.allRuns.forEach((run: RunResult) => {
          resultLines.push(
            JSON.stringify({
              runId: run.runId,
              taskId: taskResult.taskId,
              trajectory: run.trajectory,
              observation: run.observation,
              error: run.error,
              reward: run.reward,
              verifiers: run.verifiers,
            })
          );
        });
      });

      fs.writeFileSync(resultPath, resultLines.join('\n'));

      logger.info('💾 Results saved:');
      logger.info(`   📁 ${outputPath}`);
      logger.info(`   📄 ${metadataPath}`);
      logger.info(`   📄 ${resultPath} (${resultLines.length} runs)`);
      logger.info('');
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error(`❌ Run failed: ${errorMessage}`, undefined);
    throw error;
  }
};

/**
 * Runs an environment with a single prompt interactively
 *
 * @param environmentName - Name of the environment to run
 * @param prompt - User prompt to execute
 */
export const runPromptCLI = async (environmentName: string, prompt: string): Promise<void> => {
  logger.info(`🚀 Running prompt in environment: ${environmentName}`);
  logger.info(`💬 Prompt: ${prompt}`);
  logger.info('');

  // Load environment
  const envFactory = ENVIRONMENTS[environmentName];
  if (!envFactory) {
    const availableEnvs = Object.keys(ENVIRONMENTS).join(', ');
    logger.error(`❌ Environment '${environmentName}' not found. Available environments: ${availableEnvs}`, undefined);
    throw new Error(`Environment '${environmentName}' not found`);
  }

  // Create environment instance
  const env = envFactory();
  logger.info(`✅ Loaded environment: ${env.name}`);
  logger.info('');

  try {
    logger.info('🤖 Running agent...');
    const startTime = Date.now();

    const response = await runPrompt(env, prompt);

    const endTime = Date.now();
    const durationSec = (endTime - startTime) / 1000;

    logger.info('');
    logger.info('✅ Response:');
    logger.info('');
    logger.info(response);
    logger.info('');
    logger.info(`⏱️  Duration: ${durationSec.toFixed(2)}s`);
    logger.info('');
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error(`❌ Failed to run prompt: ${errorMessage}`, undefined);
    throw error;
  }
};

/**
 * Parse CLI arguments and run the environment
 *
 * Expected arguments:
 * - --env <name> : Name of the environment to run (required)
 * - --dataset <path> : Path to dataset folder or file (required for dataset mode)
 * - --prompt <text> : User prompt to execute (required for prompt mode)
 * - --output <path> : Output directory for results (optional, dataset mode only)
 * - --pass-at-k <number> : Number of runs per task (default: 1, dataset mode only)
 * - --parallelization <number> : Number of tasks to run in parallel (default: 1, dataset mode only)
 *
 * @example
 * ```bash
 * # Run with a prompt
 * tsx src/cli.ts --env travel-search --prompt "Find flights from SFO to JFK"
 *
 * # Run with a dataset
 * tsx src/cli.ts --env travel-search --dataset ./dataset --pass-at-k 3 --parallelization 5 --output ./results
 * ```
 */
export const main = async (): Promise<void> => {
  const args = process.argv.slice(2);

  // Parse arguments
  const getArg = (flag: string): string | undefined => {
    const index = args.indexOf(flag);
    return index !== -1 && args[index + 1] ? args[index + 1] : undefined;
  };

  const environmentName = getArg('--env');
  const datasetPath = getArg('--dataset');
  const prompt = getArg('--prompt');
  const outputDir = getArg('--output');
  const passAtKStr = getArg('--pass-at-k');
  const parallelizationStr = getArg('--parallelization');

  if (!environmentName) {
    logger.error('❌ Error: --env argument is required', undefined);
    logger.info('');
    logger.info('Usage:');
    logger.info('  # Interactive prompt mode:');
    logger.info('  tsx src/cli.ts --env <name> --prompt <text>');
    logger.info('');
    logger.info('  # Dataset evaluation mode:');
    logger.info('  tsx src/cli.ts --env <name> --dataset <path> [options]');
    logger.info('');
    logger.info('Options:');
    logger.info('  --env <name>               Name of environment to run (required)');
    logger.info('  --prompt <text>            User prompt to execute (required for prompt mode)');
    logger.info('  --dataset <path>          Path to dataset folder or file (required for dataset mode)');
    logger.info('  --output <path>            Output directory for results (optional, dataset mode only)');
    logger.info('  --pass-at-k <number>       Number of runs per task (default: 1, dataset mode only)');
    logger.info('  --parallelization <number> Number of tasks in parallel (default: 1, dataset mode only)');
    process.exit(1);
  }

  // Check if running in prompt mode or dataset mode
  if (prompt) {
    // Prompt mode: run interactively
    await runPromptCLI(environmentName, prompt);
  } else if (datasetPath) {
    // Dataset mode: run evaluation
    const passAtK = passAtKStr ? Number.parseInt(passAtKStr, 10) : 1;
    const parallelization = parallelizationStr ? Number.parseInt(parallelizationStr, 10) : 1;
    await runEnvironmentCLI(environmentName, datasetPath, passAtK, parallelization, outputDir);
  } else {
    logger.error('❌ Error: Either --prompt or --dataset argument is required', undefined);
    logger.info('');
    logger.info('Usage:');
    logger.info('  # Interactive prompt mode:');
    logger.info('  tsx src/cli.ts --env <name> --prompt <text>');
    logger.info('');
    logger.info('  # Dataset evaluation mode:');
    logger.info('  tsx src/cli.ts --env <name> --dataset <path> [options]');
    process.exit(1);
  }
};

// Run if called directly (ES module compatible check)
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(error => {
    logger.error('Fatal error:', error);
    process.exit(1);
  });
}
