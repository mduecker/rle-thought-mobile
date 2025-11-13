# Tool Implementation Checklist

**Quick reference guide for implementing tools in the RL Environments framework**

---

## Overview

This framework uses a **two-layer architecture**:

1. **Framework Tools** (`src/framework/environment/tools/`) - Reusable, configurable implementations
2. **Environments** (`src/environments/`) - Specific configurations that wire tools with agents and test datasets

**Key Concept**: Tools are **episode-isolated** - each test run gets a completely separate state instance through factory pattern and closure scope.

---

## Quick Start: Tool Implementation Flow

```
1. Define your tool's domain model (entities, operations)
2. Create framework tool implementation
3. Create environment that uses the tool
4. Define test dataset with verifiers
5. Run and iterate
```

---

## Framework Tool Checklist

### 1. Directory Structure Setup

```
src/framework/environment/tools/<tool-name>/
├── index.ts         # Factory function: createXXXTool()
├── types.ts         # Config, State, SeedData interfaces
├── schema/          # Entity models + Zod validation
│   ├── entity1.ts
│   ├── errors.ts
│   └── index.ts
├── tools/           # Individual tool implementations
│   ├── entity1-tools.ts
│   └── index.ts
└── README.md        # Tool documentation
```

### 2. Core Interfaces Required

**Config Interface** (`types.ts`):
```typescript
export interface ToolConfig {
  episodeId: string;              // Required for isolation
  seedData?: ToolSeedData;        // Optional initialization data
  // ... tool-specific options
}
```

**State Interface** (`types.ts`):
```typescript
export interface ToolState {
  // Your data storage (Maps, Arrays, etc.)
  entities: Map<string, Entity>;
  config: ToolConfig;
}
```

**Factory Return Type** (`index.ts`):
```typescript
export const createToolNameTool = (
  config: ToolConfig
): StatefulToolFactory<ToolState> => {
  // Implementation
};
```

### 3. Implementation Requirements

- ✅ Returns `StatefulToolFactory<TState>` interface
- ✅ Implements `lifecycle.init()` - load seed data, connect to services
- ✅ Implements `lifecycle.reset()` - cleanup resources
- ✅ Optional: `lifecycle.export()` - save artifacts
- ✅ Optional: `lifecycle.getState()` - debugging access
- ✅ All tools use Zod schemas for input validation
- ✅ Standardized error responses (see Error Structure)
- ✅ Deep clone all seed data to prevent mutations
- ✅ TypeScript strict mode (no `any` types)

### 4. State Isolation Patterns

**Pattern A: Closure-Based** (for simple tools):
```typescript
let state: State | null = null;
const getState = () => { /* validation */ return state; };
```

**Pattern B: Direct Reference** (for complex tools):
```typescript
const entities = new Map();
const state = { entities, config };
```

Both patterns create **new instances per factory invocation** = automatic episode isolation.

---

## Environment Integration Checklist

### 1. Directory Structure Setup

```
src/environments/<env-name>/
├── environment.ts    # Main: createXXXEnvironment()
├── agent.ts          # Agent configuration (model, settings)
├── tools.ts          # Tool wiring (if complex)
├── data.ts           # Default seed data
├── dataset/          # Test tasks (JSON files)
│   ├── task-001.json
│   └── task-002.json
└── README.md         # Environment documentation
```

### 2. Environment Implementation

**Key Components**:
1. Import framework tool
2. Provide seed data (from `data.ts`)
3. Configure agent
4. Return `EnvironmentConfig`

**Template**:
```typescript
export const createMyEnvironment = (config?: Config): EnvironmentConfig => {
  const episodeId = config?.episodeId ?? randomUUID();

  const toolFactory = createMyTool({
    episodeId,
    seedData: config?.seedData ?? MY_SEED_DATA,
  });

  const agent = createMyAgent();

  return {
    name: 'my-environment',
    agent,
    tools: toolFactory.tools,
    lifecycle: toolFactory.lifecycle,
    episodeId,
  };
};
```

### 3. Dataset Task Structure

Each JSON file in `dataset/`:
```json
{
  "taskId": "unique-task-id",
  "prompt": {
    "system": "You are a helpful assistant for [domain].",
    "user": "Perform [specific task]"
  },
  "verifiers": [
    {
      "type": "llm",
      "model": "gpt-4o-mini",
      "description": "Verify [what was accomplished]",
      "criteria": [
        {
          "name": "criterion_name",
          "description": "What to verify",
          "weight": 0.4
        }
      ]
    }
  ]
}
```

---

## Common Tool Patterns

### Pattern 1: Stateful Mock API
**Examples**: Stripe Mock, QuickBooks, Banking API
**Use Case**: In-memory simulation of external APIs

**Characteristics**:
- Multiple entity types (customers, invoices, payments)
- CRUD operations with business logic
- State transitions and validation
- Seed data with relationships

**Lifecycle**: Load seed data → Clear on reset → Reload seed data

---

### Pattern 2: External Service Integration
**Examples**: MCP Servers, Composio, SEC Edgar
**Use Case**: Connect to real external services

**Characteristics**:
- Dynamic tool discovery
- Authentication handling
- Connection management
- Multiple transport types (HTTP, STDIO)

**Lifecycle**: Connect → Discover tools → Disconnect on reset

---

### Pattern 3: File System Operations
**Examples**: File Explorer, Document Processor
**Use Case**: File/directory manipulation with isolation

**Characteristics**:
- Temp directory per episode
- Copy-on-write semantics
- Artifact export support
- Optional sandbox integration

**Lifecycle**: Create temp dir → Copy files → Clean up on reset

---

## Error Structure Pattern

All tools should return standardized responses:

**Success**:
```typescript
{ success: true, data: T }
```

**Error**:
```typescript
{
  error: {
    code: string,      // e.g., 'resource_missing'
    type: string,      // e.g., 'invalid_request_error'
    message: string,   // Human-readable
    param?: string     // Failed parameter (optional)
  }
}
```

**Standard Error Codes**:
- `resource_missing` - Entity not found
- `resource_conflict` - Duplicate/conflict
- `invalid_state` - Invalid state transition
- `invalid_amount` - Numeric validation failed
- `parameter_invalid` - Parameter validation failed

---

## Tool Design Guidelines

### Naming Conventions
- **Files**: `kebab-case` (e.g., `customer-tools.ts`)
- **Types**: `PascalCase` (e.g., `CustomerConfig`)
- **Functions**: `camelCase` (e.g., `createCustomerTools`)
- **Constants**: `SCREAMING_SNAKE_CASE` (e.g., `ERROR_CODES`)
- **Tools**: verb-noun pattern (e.g., `createCustomer`, `getInvoice`, `sendEmail`)

### Tool Descriptions
```typescript
tool({
  description: 'Create a new customer with name and email. Returns the customer object with generated ID.',
  // ✅ Clear action, inputs, outputs
})
```

### Input Validation
- Always use Zod schemas
- Provide helpful error messages
- Validate formats, ranges, enums

---

## Episode Isolation

**How it works**: Each factory invocation creates separate instances (new Maps, Arrays, closures). The `episodeId` is used for logging/tracking, not the isolation mechanism itself.

**Key requirements**:
- Use factory pattern (not global variables)
- Deep clone all seed data
- Episode-specific temp directories (include episodeId in path)

**Result**: Parallel execution is safe - episodes cannot interfere with each other.

---

## Critical Do's and Don'ts

### ✅ Do's

1. **Use factory pattern** - Creates new instances per episode
2. **Deep clone seed data** - Prevent mutation leaks
3. **Clean up in reset()** - Close connections, delete temp files
4. **Validate all inputs** - Use Zod schemas
5. **Return structured responses** - Success/error format
6. **Document your APIs** - JSDoc on public interfaces
7. **Follow TypeScript strict mode** - No `any` types
8. **Test isolation** - Verify parallel runs don't interfere

### ❌ Don'ts

1. **Don't use global variables** - Breaks episode isolation
2. **Don't mutate seed data** - Use copies
3. **Don't skip validation** - Always validate inputs
4. **Don't hardcode defaults** - Framework tools stay generic
5. **Don't forget cleanup** - Always implement reset()
6. **Don't mix concerns** - Keep framework/environment separate
7. **Don't skip error handling** - Return proper error structure
8. **Don't use sync I/O** - Use async APIs

---

## Testing Checklist

### Framework Tool Tests
- [ ] TypeScript compiles without errors
- [ ] All tools execute correctly
- [ ] State isolated per episodeId (parallel test)
- [ ] Seed data loads correctly
- [ ] reset() cleans up all resources
- [ ] Error cases return proper structure
- [ ] Validation schemas work as expected
- [ ] No memory leaks (run multiple times)

### Environment Tests
- [ ] Environment creates without errors
- [ ] Tools available to agent
- [ ] Dataset tasks load correctly
- [ ] Agent can execute sample tasks
- [ ] Verifiers evaluate correctly
- [ ] Artifacts export properly (if applicable)

---

## Integration Steps

### Phase 1: Framework Tool (Reusable)
1. ☐ Design domain model (entities, operations)
2. ☐ Create directory structure
3. ☐ Define types (Config, State, SeedData)
4. ☐ Implement schemas with Zod validation
5. ☐ Implement tool functions
6. ☐ Implement factory with lifecycle
7. ☐ Add to framework exports
8. ☐ Write tool README

### Phase 2: Environment (Specific)
9. ☐ Create environment directory
10. ☐ Define seed data in `data.ts`
11. ☐ Configure agent in `agent.ts`
12. ☐ Wire tools in `environment.ts`
13. ☐ Create dataset tasks (3-5 tasks minimum)
14. ☐ Write environment README
15. ☐ Test end-to-end

### Phase 3: Validation
16. ☐ Run `npm run typecheck`
17. ☐ Test single episode execution
18. ☐ Test parallel episode execution
19. ☐ Verify state isolation
20. ☐ Review documentation completeness

---

## Reference Implementations

**Study these for patterns**:

### Mock APIs
- [stripe-mock](src/framework/environment/tools/stripe-mock/) - Complex multi-entity mock
- [email](src/framework/environment/tools/email/) - Simple mock with seed data

### External Integrations
- [mcp](src/framework/environment/tools/mcp/) - Multiple transport types
- [composio](src/framework/environment/tools/composio/) - Auth handling

### File Operations
- [file-explorer](src/framework/environment/tools/file-explorer/) - Temp dirs + sandbox

### Complete Environments
- [mini-stripe](src/environments/mini-stripe/) - Full example with dataset
- [financial-analyst](src/environments/financial-analyst/) - Multiple tool composition
- [travel-search](src/environments/travel-search/) - Simple MCP integration

---

## Common Issues & Solutions

| Issue | Cause | Solution |
|-------|-------|----------|
| "Tool not initialized" | Forgot init() | Call lifecycle.init() before use |
| State sharing between episodes | Global variables | Use factory pattern correctly |
| Seed data mutations | No cloning | Deep clone in loadSeedData() |
| TypeScript errors | Missing types | Add proper types, avoid `any` |
| Tools not available | Wrong return type | Return StatefulToolFactory |
| Cleanup failures | Missing reset logic | Implement proper cleanup |

---

## Quick Command Reference

```bash
# Type check
npm run typecheck

# Run environment
npm run start <environment-name>

# Run specific task
npm run start <environment-name> --task <task-id>

# Run with parallel episodes (future)
npm run start <environment-name> --parallel 3
```

---

**Version**: 1.0.0
**Last Updated**: 2025-01-13
