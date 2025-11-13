# RL Environments - Mini Outlook Tool Implementation

This repository contains the framework and specifications for implementing a **mini-outlook** tool that simulates Microsoft Outlook email functionality for AI agent training.

## Project Overview

You'll be implementing a backend-only tool that mirrors the **Microsoft Graph Mail API v1.0** with highest possible fidelity. This tool will be used in a reinforcement learning (RL) environment where AI agents learn email management workflows.

**Critical Requirement**: Tool traces must be indistinguishable from the real Microsoft Graph Mail API so agents can transfer their learned skills to production systems.

## Documentation

Read in this order:

1. **[README.md](./README.md)** ← You are here
   - Project overview and quick start
   - What you'll implement
   - Key concepts

2. **[MINI_OUTLOOK_SPEC.md](./MINI_OUTLOOK_SPEC.md)** ← Read this next
   - Complete tool specification
   - 9 email operations to implement
   - API fidelity requirements
   - Testing checklist (12 items)
   - Deliverables

3. **[TOOLS_IMPL_CHECKLIST.md](./TOOLS_IMPL_CHECKLIST.md)** ← Reference while coding
   - Two-layer architecture
   - StatefulToolFactory pattern
   - State isolation requirements
   - Code organization standards

## Quick Start

### 1. Installation

```bash
# Clone repository
git clone <your-repo-url>
cd rle-starter

# Install dependencies
npm install
```

### 2. Configuration

Copy environment file and add API keys:

```bash
cp .env.example .env.local
```

Edit `.env.local`:
```bash
ANTHROPIC_API_KEY=your_key_here
OPENAI_API_KEY=your_key_here
GOOGLE_GENERATIVE_AI_API_KEY=your_key_here
```

### 3. Study Example Implementations

Review these existing tools to understand patterns:

```bash
# Stripe Mock - Stateful API mock (similar to what you'll build)
src/framework/environment/tools/stripe-mock/

# Mini-Stripe Environment - Complete environment example
src/environments/mini-stripe/

# Financial Analyst - Multi-tool environment
src/environments/financial-analyst/
```

### 4. Run Type Checking

```bash
npm run typecheck
```

## Implementation Workflow

Follow these steps (detailed in [MINI_OUTLOOK_SPEC.md](./MINI_OUTLOOK_SPEC.md)):

1. **Read docs**: Review [MINI_OUTLOOK_SPEC.md](./MINI_OUTLOOK_SPEC.md) fully, then reference [TOOLS_IMPL_CHECKLIST.md](./TOOLS_IMPL_CHECKLIST.md)
2. **Study examples**: Review `stripe-mock/` for patterns
3. **Implement framework tool**: Build in `src/framework/environment/tools/outlook-mock/`
4. **Create environment**: Add seed data to `src/environments/mini-outlook/`
5. **Write tests**: Author at least 3 dataset tasks with LLM verifiers
6. **Verify & submit**: Run `npm run typecheck`, verify tests, prepare PR

## Project Structure

```
rle-starter/
├── MINI_OUTLOOK_SPEC.md          # ⭐ Tool specification (START HERE)
├── TOOLS_IMPL_CHECKLIST.md       # ⭐ Framework guide
├── src/
│   ├── framework/
│   │   ├── types/                # TypeScript interfaces
│   │   └── environment/
│   │       └── tools/            # Tool implementations
│   │           ├── stripe-mock/  # 📖 Reference: Stateful mock
│   │           └── outlook-mock/ # 🔨 YOU IMPLEMENT THIS
│   ├── environments/
│   │   ├── mini-stripe/          # 📖 Reference: Environment
│   │   └── mini-outlook/         # 🔨 YOU IMPLEMENT THIS
│   └── cli.ts                    # CLI runner
├── .env.example
├── .env.local                    # Your API keys (gitignored)
└── package.json
```

## What You'll Implement

### 1. Framework Tool (`src/framework/environment/tools/outlook-mock/`)

**9 Email Operations:**
- `listMessages` - List/search messages with filtering and pagination
- `getMessage` - Get single message by ID
- `createDraftMessage` - Create draft email
- `sendMail` - Send new email
- `replyToMessage` - Reply to message
- `replyAllToMessage` - Reply all to message
- `forwardMessage` - Forward message
- `updateMessage` - Update message (mark read/unread)
- `deleteMessage` - Soft delete message

**Requirements:**
- TypeScript types matching Graph API Message resource
- Zod schemas for input validation
- Graph API error response format
- StatefulToolFactory pattern with lifecycle hooks
- State isolation per episodeId

### 2. Test Environment (`src/environments/mini-outlook/`)

**Components:**
- Seed data with 10-20 finance/banking email threads
- At least 3 dataset tasks with LLM verifiers
- Environment configuration wiring tools to agent
- README with usage instructions

## Key Concepts

### Two-Layer Architecture

**Framework Layer** (reusable):
- Generic implementation
- No hardcoded defaults
- Accepts seed data via config
- Multiple environments can reuse it

**Environment Layer** (specific):
- Provides domain-specific seed data
- Wires tools with agent
- Includes test dataset

### State Isolation

Each test run (episode) gets completely isolated state:
- Factory pattern creates new instances per episode
- Deep clone all seed data
- No shared state between episodes
- Parallel execution is safe

### API Fidelity

Your implementation must match Microsoft Graph Mail API exactly:
- HTTP status codes (200, 201, 202, 204, 400, 404)
- Error response format with `error.code`, `error.message`, `error.innerError`
- Field names (camelCase: `toRecipients`, `ccRecipients`, etc.)
- Behavior (reply preserves conversationId, forward creates new one)
- Realistic IDs (base64-like: `AAMkAG...`)

## Testing

### Type Check
```bash
npm run typecheck
```

### Run Environment
```bash
npm run run:mini-outlook
```

### Unit Testing

See [MINI_OUTLOOK_SPEC.md](./MINI_OUTLOOK_SPEC.md#testing--validation) for the complete 12-item unit testing checklist covering:
- Pagination and filtering
- Message CRUD operations
- Reply/forward behavior
- Error validation

## Submission

Submit via pull request with:

1. **Framework tool** - Complete implementation with types, schemas, tools, README
2. **Environment** - Seed data, tasks, verifiers, README
3. **PR description** - Summary, testing evidence, link to spec

**Review Criteria:**
- ✅ All 9 operations work correctly
- ✅ API fidelity - traces indistinguishable from real Graph API
- ✅ Error handling matches Graph error format
- ✅ Framework compliance - follows StatefulToolFactory pattern
- ✅ Test coverage - unit tests pass, dataset tasks verified

## Reference Documentation

**Microsoft Graph Mail API:**
- [Mail API Overview](https://learn.microsoft.com/en-us/graph/api/resources/mail-api-overview?view=graph-rest-1.0)
- [Message Resource](https://learn.microsoft.com/en-us/graph/api/resources/message?view=graph-rest-1.0)
- [Graph Error Model](https://learn.microsoft.com/en-us/graph/errors)

**Framework Patterns:**
- [TOOLS_IMPL_CHECKLIST.md](./TOOLS_IMPL_CHECKLIST.md) - Complete framework guide
- Study `src/framework/environment/tools/stripe-mock/` for reference implementation

## Support

Questions during implementation:
1. Check existing tools in `src/framework/environment/tools/`
2. Review framework types in `src/framework/types/`
3. Consult [MINI_OUTLOOK_SPEC.md](./MINI_OUTLOOK_SPEC.md)
4. Follow patterns in [TOOLS_IMPL_CHECKLIST.md](./TOOLS_IMPL_CHECKLIST.md)

---

**Version**: 1.0.0 | **Date**: 2025-01-13
