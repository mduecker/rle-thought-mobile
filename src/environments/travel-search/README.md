# Travel Search Environment

An RL environment for testing AI agents' ability to search for flights using MCP
(Model Context Protocol) tools.

## Overview

This environment connects to the Fli MCP server
(`https://server.smithery.ai/@punitarani/fli/mcp`) which provides flight search
capabilities. The agent can autonomously search for flights and present options
to users.

## Features

- **MCP Integration**: Complete example of connecting to HTTP MCP servers
- **Authentication Support**: Supports both public and authenticated MCP servers
- **Multiple Server Support**: Can connect to multiple MCP servers
  simultaneously
- **Graceful Error Handling**: Continues operation even if some servers fail to
  connect

## Configuration

### Setting Up MCP Servers

Configure MCP servers via environment variable:

```bash
# In .env.local or as environment variable
MCP_SERVERS='[
  "https://public-server.com/mcp",
  {
    "url": "https://server.smithery.ai/@punitarani/fli/mcp",
    "headers": { "Authorization": "Bearer YOUR_API_KEY" }
  }
]'
```

Or directly in `tools.ts`:

```typescript
const mcpTools = createMCPTool({
  servers: [
    // Public server (no auth)
    'https://public-mcp-server.com/mcp',

    // Authenticated server
    {
      url: 'https://auth-server.com/mcp',
      headers: { Authorization: 'Bearer YOUR_API_KEY' },
    },
  ],
  episodeId,
});
```

## Usage

### Running the Environment

```bash
# From packages/rl-environments
# Set MCP_SERVERS environment variable first
export MCP_SERVERS='[...]'
yarn run:travel-search
```

### Example Task

The environment includes a sample task (`dataset/task-001.json`) that asks the
agent to:

- Search for direct flights from San Francisco (SFO) to New York (JFK)
- Find options departing on December 15th, 2024
- List prices, departure times, and airline names

```
yarn tsx environmentsV2/cli.ts --env travel-search --dataset environmentsV2/travel-search/dataset/task-001.json --output ./output/travel-search --pass-at-k 3 --parallelization 3
```

## Architecture

### Agent

- **Model**: Gemini 2.5 Flash
- **Role**: Travel assistant specialized in flight search
- **Behavior**: Autonomous, thorough, and precise

### Tools

- **MCP Tools**: Flight search capabilities from Fli MCP server
- **Connection**: HTTP transport (production-ready)
- **Schema**: Auto-discovered from MCP server

### Verifiers

- LLM-based verification using GPT-4o-mini
- Evaluates completeness, information quality, and relevance
- Weighted rubric scoring

## MCP Server Examples

### Flight Search Servers

Most flight search MCP servers require API keys:

```typescript
{
  url: 'https://server.smithery.ai/@punitarani/fli/mcp',
  headers: { 'Authorization': 'Bearer YOUR_SMITHERY_API_KEY' }
}
```

### Public MCP Servers

Look for public MCP servers in the
[MCP Server Registry](https://mcpservers.org/) or
[Smithery](https://smithery.ai/servers).

### Testing Without MCP Servers

The environment will work without MCP servers configured. The agent will:

- Report that no flight search tools are available
- Explain it cannot provide real-time flight information
- Direct users to actual booking websites

This demonstrates proper agent behavior when tools are unavailable.

## Dataset Structure

Each task should include:

- `taskId`: Unique identifier
- `prompt.system`: User request for flight search
- `verifiers`: Evaluation criteria for agent performance

See `dataset/task-001.json` for a complete example.
