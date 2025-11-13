# RL Environments Starter Kit

A framework for building and testing AI agent environments with reinforcement learning paradigms. This starter kit provides a complete foundation for creating custom environments where AI agents can interact with tools, complete tasks, and be evaluated on their performance.

## Overview

This framework enables you to:
- **Build custom environments** for AI agents with specific tools and capabilities
- **Define datasets** with tasks and verification criteria
- **Run experiments** with configurable parallelization and retry logic
- **Track results** with detailed logging and experiment tracking (Braintrust integration)
- **Integrate external tools** via MCP (Model Context Protocol), Composio, Daytona, and custom implementations

## Quick Start

### 1. Installation

```bash
# Clone or copy this repository
git clone <your-repo-url>
cd rle-starter

# Install dependencies (using npm, yarn, or pnpm)
npm install
# or
yarn install
```

### 2. Configuration

Copy the example environment file and add your API keys:

```bash
cp .env.example .env.local
```

Edit `.env.local` with your API keys:
```bash
ANTHROPIC_API_KEY=your_key_here
OPENAI_API_KEY=your_key_here
GOOGLE_GENERATIVE_AI_API_KEY=your_key_here
```

### 3. Run an Example

Try the included example environments:

```bash
# Travel search (MCP integration)
npm run run:travel-search

# Financial analyst (SEC filings + market data, requires Docker)
npm run run:financial-analyst
```

**travel-search** demonstrates:
- Agent configuration with Gemini 2.5 Flash
- MCP tool integration for flight search
- LLM-based verification with GPT-4o-mini
- **Note**: Requires external MCP server API keys

**financial-analyst** demonstrates:
- Docker-based MCP server (SEC Edgar)
- Optional Composio integration (Polygon market data)
- Real-world data analysis
- Graceful degradation when optional tools unavailable
- **Note**: Requires Docker running

## Project Structure

```
rle-starter/
├── src/
│   ├── framework/           # Core framework code
│   │   ├── types/          # TypeScript type definitions
│   │   ├── environment/    # Environment utilities
│   │   │   └── tools/      # Tool integrations (MCP, Composio, Daytona)
│   │   ├── dataset.ts      # Dataset loading and management
│   │   └── runner.ts       # Experiment runner
│   ├── environments/        # Your custom environments
│   │   ├── travel-search/  # Example: MCP integration
│   │   └── financial-analyst/  # Example: Docker MCP + Composio
│   ├── cli.ts              # CLI for running environments
│   └── instrumentation.ts  # OpenTelemetry setup
├── .env.example            # Environment variables template
├── .env.local             # Your local configuration (gitignored)
├── package.json
├── tsconfig.json
└── README.md
```

## Creating Your Own Environment

### Step 1: Create Environment Directory

```bash
mkdir -p src/environments/my-environment
cd src/environments/my-environment
```

### Step 2: Define Your Agent

Create `agent.ts`:

```typescript
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import type { LanguageModelV1 } from 'ai';
import type { CoreTool } from 'ai';

export const createMyAgent = (tools: Record<string, CoreTool>): LanguageModelV1 => {
  const google = createGoogleGenerativeAI();

  return google('gemini-2.5-flash-preview-0514', {
    // Configure your agent's behavior
    structuredOutputs: true,
  });
};
```

### Step 3: Define Your Tools

Create `tools.ts`:

```typescript
import { z } from 'zod';
import type { CoreTool } from 'ai';

export const createMyTools = (episodeId: string) => {
  const tools: Record<string, CoreTool> = {
    myCustomTool: {
      description: 'Description of what this tool does',
      parameters: z.object({
        input: z.string().describe('Input parameter'),
      }),
      execute: async ({ input }) => {
        // Your tool implementation
        return { result: 'Tool output' };
      },
    },
  };

  return {
    tools,
    lifecycle: {
      setup: async () => {
        console.log('Setting up tools...');
      },
      cleanup: async () => {
        console.log('Cleaning up tools...');
      },
    },
  };
};
```

### Step 4: Configure Your Environment

Create `environment.ts`:

```typescript
import type { EnvironmentConfig } from '../../framework/types';
import { randomUUID } from 'node:crypto';
import { createMyAgent } from './agent';
import { createMyTools } from './tools';

export const createMyEnvironment = (episodeId?: string): EnvironmentConfig => {
  const id = episodeId ?? randomUUID();

  const toolFactory = createMyTools(id);
  const agent = createMyAgent(toolFactory.tools);

  return {
    name: 'my-environment',
    agent,
    tools: toolFactory.tools,
    lifecycle: toolFactory.lifecycle,
    episodeId: id,
  };
};
```

### Step 5: Create Your Dataset

Create `dataset/task-001.json`:

```json
{
  "taskId": "task-001",
  "prompt": {
    "system": "You are a helpful assistant. Complete the following task: [describe the task]"
  },
  "verifiers": [
    {
      "type": "llm",
      "description": "Verify the agent completed the task correctly",
      "criteria": [
        {
          "name": "completeness",
          "description": "The agent provided a complete answer",
          "weight": 0.5
        },
        {
          "name": "accuracy",
          "description": "The agent's answer is accurate",
          "weight": 0.5
        }
      ]
    }
  ]
}
```

### Step 6: Add Run Script

Add to `package.json`:

```json
{
  "scripts": {
    "run:my-environment": "DOTENV_CONFIG_PATH=.env.local tsx -r dotenv/config ./src/environments/my-environment/environment.ts"
  }
}
```

## Framework Features

### Tool Integrations

#### MCP (Model Context Protocol)
Connect to MCP servers for standardized tool access:

```typescript
import { createMCPTool } from '../../framework/environment/tools/mcp';

const mcpTools = createMCPTool({
  servers: [
    'https://public-mcp-server.com/mcp',
    {
      url: 'https://auth-server.com/mcp',
      headers: { Authorization: 'Bearer YOUR_API_KEY' }
    }
  ],
  episodeId,
});
```

#### Composio
Integrate 100+ third-party apps:

```typescript
import { createComposioTools } from '../../framework/environment/tools/composio';

const composioTools = await createComposioTools({
  apiKey: process.env.COMPOSIO_API_KEY,
  tools: ['GITHUB_STAR_A_REPOSITORY_FOR_THE_AUTHENTICATED_USER'],
  episodeId,
});
```

#### Daytona
Create isolated sandbox environments:

```typescript
import { SandboxManager } from '../../framework/environment/tools/daytona';

const sandbox = new SandboxManager({
  apiKey: process.env.DAYTONA_API_KEY,
  apiUrl: process.env.DAYTONA_API_URL,
});

await sandbox.setup({
  image: 'ubuntu:latest',
  episodeId
});
```

### Verification

The framework supports multiple verification methods:

#### LLM-Based Verification
Uses language models to evaluate agent responses:

```json
{
  "type": "llm",
  "model": "gpt-4o-mini",
  "criteria": [
    {
      "name": "criterion_name",
      "description": "What to evaluate",
      "weight": 0.5
    }
  ]
}
```

#### Custom Verifiers
Implement your own verification logic:

```typescript
import type { Verifier } from '../../framework/types';

export const myVerifier: Verifier = async (context) => {
  const { agent_response, task } = context;

  // Your verification logic
  const passed = /* your logic */;

  return {
    passed,
    score: passed ? 1.0 : 0.0,
    details: 'Verification details',
  };
};
```

### Dataset Management

Load and manage task datasets:

```typescript
import { loadDataset } from '../../framework/dataset';

const tasks = await loadDataset('./dataset');
// Returns array of tasks with taskId, prompt, and verifiers
```

### Experiment Runner

Run experiments with advanced configuration:

```typescript
import { runExperiment } from '../../framework/runner';

const results = await runExperiment({
  environment: createMyEnvironment,
  dataset: tasks,
  config: {
    passAtK: 3,              // Number of attempts per task
    parallelization: 5,      // Concurrent episodes
    maxRetries: 2,           // Retries on failure
    braintrustProject: 'my-project',  // Optional: Braintrust tracking
  },
});
```

## API Reference

### Core Types

#### `EnvironmentConfig`
```typescript
interface EnvironmentConfig {
  name: string;
  agent: LanguageModelV1;
  tools: Record<string, CoreTool>;
  lifecycle?: {
    setup?: () => Promise<void>;
    cleanup?: () => Promise<void>;
  };
  episodeId: string;
}
```

#### `Task`
```typescript
interface Task {
  taskId: string;
  prompt: {
    system: string;
    user?: string;
  };
  verifiers: Verifier[];
  metadata?: Record<string, any>;
}
```

#### `Verifier`
```typescript
interface Verifier {
  type: 'llm' | 'custom';
  model?: string;  // For LLM verifiers
  description?: string;
  criteria?: VerificationCriterion[];
  execute?: (context: VerificationContext) => Promise<VerificationResult>;
}
```

## Best Practices

### 1. Tool Design
- Keep tools focused and single-purpose
- Provide clear descriptions and parameter schemas
- Handle errors gracefully
- Use proper lifecycle management (setup/cleanup)

### 2. Agent Configuration
- Choose appropriate models for your task complexity
- Configure structured outputs when needed
- Set reasonable token limits
- Consider cost vs. performance tradeoffs

### 3. Dataset Creation
- Start with a small, diverse set of tasks
- Write clear, unambiguous task descriptions
- Define measurable verification criteria
- Include edge cases and failure scenarios

### 4. Verification
- Use multiple criteria for comprehensive evaluation
- Weight criteria based on importance
- Consider both automated and LLM-based verification
- Log detailed verification results for debugging

### 5. Experiment Management
- Use Braintrust for experiment tracking
- Start with low parallelization for debugging
- Monitor API costs during development
- Save and version your results

## Troubleshooting

### Common Issues

**Problem**: Tools not available to agent
- Check tool descriptions are clear
- Verify tool parameters are properly typed
- Ensure tools are passed to agent creation

**Problem**: MCP server connection fails
- Verify server URL is correct
- Check authentication headers
- Ensure server is accessible from your network

**Problem**: Verification fails unexpectedly
- Review verification criteria descriptions
- Check agent response format matches expectations
- Add logging to verification logic

**Problem**: High API costs
- Reduce `passAtK` and `parallelization`
- Use smaller/cheaper models for development
- Cache responses when possible

## Examples

This starter includes two example environments:

### 1. Travel Search (`src/environments/travel-search/`)

Demonstrates:
- MCP tool integration (HTTP-based)
- Agent configuration with Gemini 2.5 Flash
- Task dataset structure
- LLM-based verification
- Lifecycle management

**Limitations**: Requires external MCP server API keys

### 2. Financial Analyst (`src/environments/financial-analyst/`)

Demonstrates:
- Docker-based MCP server (SEC Edgar)
- Optional Composio integration (Polygon)
- Multi-source tool combination
- Graceful degradation
- Real-world data analysis

**Requirements**: Docker must be running

> **Note**: A comprehensive stateful example (mini-stripe) demonstrating offline functionality with in-memory state management is planned for the future.

## Contributing

**For Framework Development**:
1. Follow the existing code structure
2. Add comprehensive documentation
3. Include example usage
4. Test thoroughly with various scenarios
5. Consider backward compatibility

## License

[Your License Here]

## Support

For questions or issues:
- Check the example environment in `src/environments/travel-search`
- Review the framework code in `src/framework`
- Consult the type definitions in `src/framework/types`

## Roadmap

Future improvements planned:
- [ ] Package the framework as a standalone npm package
- [ ] Add more tool integrations
- [ ] Enhance verification capabilities
- [ ] Improve experiment tracking and visualization
- [ ] Add testing utilities
- [ ] Create more example environments
