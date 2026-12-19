# Generating isolated boundary tests for agent resource graders

Does each grader limit have a test that actually isolates it? Traverse reachable resource vectors breadth first. A failure witness must violate exactly one cap on its last action while every earlier prefix is valid. Equality witnesses catch graders that reject a value at the allowed limit.

## Mathematical model

$$
S_{t+1}=S_t+c(a_t),\qquad S_t\leq B
$$

With an action cap of four and a cost cap of twelve, five low-cost queries can isolate the action check. Two exports costing seven each can isolate cost if storage is still valid. Neither case distinguishes a strict comparator at cost twelve. That requires an equality witness.

## Input contract

Supply inclusive integer caps and complete, nonnegative per-action resource vectors. The depth bound limits the number of actions in a witness. State merging is exact for additive, history-independent costs. Alphabetical action ordering breaks shortest-path ties. A null witness means none was found within the stated bound.

Read the [complete JSON fixture](../examples/input.json) alongside the [input handling code](../verifierbounds/model.py). Keep the fixture order when comparing the saved output. If a data transformation changes units, document the conversion before fitting or replaying the model.

## Why this validation design

Replay generated cases through a separate evaluator. For each resource, simulate deleting the check, rejecting equality and increasing the cap by one. A mutation survives if no case changes the verdict. Survival may reflect an unreachable boundary.

Read null witnesses together with the search bound. If a sequence reaches multiple failures at once, its verdict can mask a missing rule. The mutation study considers the complete set of violated resources. A grader returning only its first error exposes less information.

## Cost and failure modes

Equal cumulative vectors have identical futures under additive costs. The shortest path to each vector dominates all longer paths. This argument fails when an action unlocks another tool, consumes a coupon or frees storage. The exact suite search has a separate exponential budget.

Costs cannot decrease. This lets the search prune any violating prefix. The model excludes refunds, timeouts and tools whose costs depend on previous calls. A hard state budget prevents unbounded memory use. The example uses synthetic data. Its results are a check on the implementation and carry no empirical performance claim.

[Study protocol](experiment.md) · [Cross-language verification](verification.md)
