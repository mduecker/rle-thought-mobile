# RL Environment Framework

**Principles**

1. Don’t reinvent the wheel
2. Build a good foundation for velocity and scale
3. Environments need to be easily isolated
4. Able to run 1 or 10k tasks deterministically
5. Modular to add, update and improve
6. Goal is to go from 0-1 and 1-10

# Environment

- Agent - the LLM Agent performing the task in the environment
- Tools - skills to interact with and perform actions in the real-world or
  environment
- Verifiers
  - Output - items with rules on how the final output should be graded
  - State - final evaluation of the environment state
  - Trajectory - evaluate the performance of the trajectory

## Runner

Run the Agent in an Environment

- Task Prompt
- Config
  - Pass@k - get the best performance from `k` runs
  - Consensus - run the verifiers `n` times and evaluate based on `unanimous` or
    `majority`

Runner can accept an environment and dataset.

It runs `p` tasks from dataset in parallel

Each task can run `k` passes in parallel

Within each task `n` verifiers run in parallel

> The Dataset is not a part of the environment itself. An environment by
> definition is just a deterministic reproducible emulator for an agent. An
> environment does not require a dataset as a dependency and instead the runner
> injects the tasks from the dataset to the environment.

> The Toolset is a part of the environment and is passed in to the agent. The
> toolset is what makes the environment unique, as different environments can
> support different capabilities. However, the Agent itself can also have
> internal/native tools that is seperate from the environment. For example, web
> search can be a tool that an agent can have, or native code execution.

---

# Verifiers

They are used to evaluate the performance of an agent in an environment for a
given task.

We have the following verifiers that evaluate different features of each run:

1. Output - final output to validate the completeness of a task from the
   perspective of the LLM Agent. The verifier is rudimentary and assumes the LLM
   Agent doesn’t lie. Ex. Agent says it completed the task successfully.
2. State - the actual data diff to ensure mutations to the data are accurate and
   complete. This verifier ensures the actual data was updated correctly. Ex.
   Agent creates a new document, so we verify the document exists.
3. Trajectory - the path to complete the task to score how optimal the path is.
   Penalize the agent’s extraneous and unnecessary actions irrelevant to
   performing the task. Ex. A task that takes 3 valid steps is scored higher
   than an agent that takes 9 steps where the first 6 where trial-and-error to
   promote intentional agents over random agents.

The reward is the weighted average of Output/State/Trajectory. Where the score
of output/state/trajectory are weighted averages of their rubric criteria.

## Rubrics

Rubrics are a way to define criteria with weights.

Each criteria can be evaluated using an LLM, tools to validate with the
environment’s state, or running code (tbd how).

Verifiers need to be ~100% deterministic, especially when using LLM as a judge.
You can NOT assume the LLM is always going to understand your intent and CAN
hallucinate.

Consensus voting helps mitigate this.

- unanimous should be used in cases where the verifier has implicit bias to pass
  an incomplete or partially-complete task. In these cases we want to be
  stricter and assume it is safer to fail.
- majority should be used in most cases where we want to simply increase the
  accuracy of an LLM to evaluate the output. n=3 with p=0.95 increases accurate
  evaluation rate to 0.9925 from 0.95, a 6x improvement.

## Reward

The reward is the weighted average of the verifiers.

Each verifier has a rubric, and the score of a verifiers is the weighted average
of the criteria.

### Example

We have an environment that has 1 tool: Calculator.

The Agent is given a task to find the product of 2 and the largest prime number
between 10 and 20 and list out the reasoning steps.

We can have 2 verifiers:

1. Output (w=0.75)
   1. The final answer should be 38 (w=1)
2. Trajectory (w=0.25)
   1. The Agent identifies 19 as the largest prime number between 10 and 20
      (w=0.8)
   2. The Agent correctly multiples 19 and 2 (0.2)

If the agent outputs 34 as the answer, with steps 17 as the prime number and 34
as the product,

The verifiers evaluate as follows:

1. Output: 0
2. Trajectory: 0+0.2 = 0.2

Reward = 0*0.75 + 0.2*0.25 = 0.05

## Observer

> I am not 100% sure on how to architect this.

The environment needs to expose additional functionality for monitoring,
logging, and data checking exclusive for the verifiers to be able to work
correctly. These may or may not be tools exposed to the Agent.

For example, if an environment has access to an excel tool. We want to allow the
verifiers to have direct access to the excel file to be able to read its
contents and actually verify the data deterministically.

---

# Data

## Configuration

We need to define each task in a `task-xxx.json` file with all the information
related to the environment, agent, and task:

1. Input Task
2. Expected Answer or Response
3. Run configuration
4. Verifiers

```json
{
    "taskId": "task-001",
    "prompt": {
        "system": "You are a useful AI Assistant",
        "user": "Which side does the sun rise?"
    },
    "answer": "east", // optional;for backwards compat
    "config": {
		    "passAtK": 3,
    }
    "verifiers": {
        "verifiers": [
            {
                "verifier": {
                    "id": "task-accuracy",
                    "kind": "output",
                    "answer": "east",
                    "rubric": {
                        "id": "simple-accuracy-rubric",
                        "name": "Simple Accuracy Verifier",
                        "description": "Checks if the answer is 'east' (case-insensitive).",
                        "criteria": [
                            {
                                "id": "accuracy",
                                "name": "Accuracy",
                                "description": "The response must state 'east' as the side where the sun rises.",
                                "weight": 1.0,
                                "evaluationType": "llm-judge"
                            }
                        ]
                    }
                },
                "weight": 1.0
            }
        ],
        "consensus": {
            "n": 3,
            "strategy": "majority"
        }
    }
}
```

It is critical for us to be able to configure tasks and verifiers outside of the
code and not be hard-coded to allow for us to build a variety of tasks with
diversity requiring different environments, agents, and verifiers.

## Output

Each runner instance will save 2 files:

`metadata.json`

- Environment
  - Tools
- Agent
  - Prompts
- Config

`result.jsonl`

- Each row is 1 run
  - Messages (trajectory traces)
  - Observation (final output)
  - Error (if run failed)
  - Reward (0-1)
  - Verifiers (breakdown)
  - Config
    - Verifiers
    - Pass@
    - Consensus

## Delivery

The `result.jsonl` file contains all the detailed trace information at each step
that allows fully reconstructing the agent run in an environment. However, this
is too granular and often not the format that’s useful for training and
evaluation.

We will have scripts to transform this `result.jsonl` file to a more useful and
deliverable `data.jsonl` file format.

> Deliverable data format is TBD

---

# Tools

Tools are skills that allow an agent to interact and perform actions in the real
world, and including the environment itself. A Tool is a collection of functions
where each function performs a specific action.

A LLM agent can have access to multiple tools where each tool has multiple
distinct functions.

A function within a tool must be focused and perform 1 specific action. The
function must also be defined clearly, using simple human readable function
names along with a minimal and logical set of arguments with appropriate
datatypes.

> Tool is used synonymously with an “App” in this scenario and in code. For
> example, an “Email Tool” is simply a collection of Email Functions where each
> function performs a specific action within an email platform such as read
> inbox, star email, or send an email. We should continue to refer to each
> collection as a “Tool” and each action as a “Function Call”.

> With the Vercel AI SDK and also LLM APIs, we have to always pass in a flat
> array of tools, with no distinction for apps. So it is what it is.

> I’n not opinionated on what we call them. Just want to have everything in
> writing to align on.

## Creating Tools

We’re using the Vercel AI SDK format to build tools.

We define tools using:

- name: unique signature
- params: input args schema
- execute: function for the agent to run the tool

## MCPs

> WIP TBD

MCPs are ubiquitous and standardized and a no-brainer to add support for —
Asymmetric ROI.

It is not perfect by any means, but it is:

1. Mentioned in almost all RFPs
   1. All LLMs support MCPs for a reason
2. An active ecosystem with existing MCPs
   1. Allows us to use existing open-source tools

For now, only support HTTP servers with no auth.

---

# Observability

We trace all LLM calls with AI SDK using Braintrust for observability.

The instrumentation is configured in `instrumentation.ts` and provides
comprehensive tracing for debugging and production monitoring with minimal code
(<100 LOC).

---

# Notes

- Build the environment and agent in a way to facilitate at-will exploration and
  problem-solving.
- Do not just pass in all the available data in the context. The agent needs to
  manually explore the data using tool calls emulating real-world applications.
- The environment needs to be deterministic, running the same agent 5 times
  should lead to 5 different outputs and terminal states.
- The LLM is more concerned about its capabilities and access to tools more than
  the actual tool itself.
  - The interface is what matters as that is both what is used in a real-world
    environment and also used for training and evaluation.
  - For example, if we can build a toolset that perfectly emulates Google
    slides, without actually using Google slides, we should do that.

# Glossary

- **Environment** - A deterministic reproducible emulator for an agent to
  perform tasks in.
- **Agent** - The LLM performing tasks in the environment using available tools.
- **Tools** - A collection of functions that enable an agent to interact with
  and perform actions in the environment.
- **Functions** - Individual actions within a tool that perform one specific
  task.
- **Verifiers** - Components that evaluate agent performance: Output (task
  completeness), State (data accuracy), and Trajectory (path efficiency).
- **Rubrics** - A set of weighted criteria used to evaluate performance.
- **Criteria** - Individual evaluation points within rubrics.
