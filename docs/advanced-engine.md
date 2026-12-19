# Probability of the first budget violation

The [Go engine](../engines/main.go) propagates a distribution over reachable states for a finite sequence of independent actions. It measures how often the grader rejects a run, which action triggers rejection and which budgets fail together.

```sh
go run ./engines -transitions 5000000 < examples/input.json
go test ./engines
```

The example has an action budget of four and a horizon of six. Every action increments that counter, so rejection is certain even when the action budget rises to five. Under uniform actions the expected number of attempted steps, including the rejected step, is 3.546875. A null effect on final rejection can coexist with a change in timing.

## Distribution model

By default every action is equally likely. The optional JSON field `action_weights` takes one nonnegative number per action. The engine normalizes the weights and reuses the same distribution at every step. Action costs must be nonnegative integers. Resource names cannot contain the plus sign because it joins the names of simultaneous failures.

```mermaid
flowchart LR
    A[Live state mass] --> B[Action probabilities]
    B --> C[Increment resource vector]
    C --> D{Above a cap?}
    D -->|Yes| E[First failure by set and action]
    D -->|No| F[Combine identical vectors]
    F -->|Next tick| A
```

Each rejected transition is absorbed once. At every step the sum of the remaining and newly rejected mass equals the previous live mass. The conditional hazard divides the new failures by the previous live mass. It is undefined when no state survived to that step. Summing the probability of being alive before each action gives the expected attempted length.

## Counterfactuals and limits

Each sensitivity scenario raises a single budget by one integer unit and replays the same action law. The difference in rejection probability is the chance of avoiding rejection by the horizon under that relaxation. Simultaneous failures can mask the effect of a single cap.

The recurrence enumerates possible vectors with floating-point probabilities. It stops at 100,000 distinct live states or the shared transition budget across all scenarios. Tiny path masses can underflow. The simulator assumes actions are independent of their prior outcomes, so it cannot reproduce a policy that switches tools in response to its remaining budget.
